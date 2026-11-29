#!/usr/bin/env python3

import json
import logging
import os
import hashlib
import re
import sys
from datetime import datetime

try:
    import defusedxml.ElementTree as ET
except ImportError:
    raise ImportError(
        "defusedxml is required for secure XML parsing. Install it with: uv pip install defusedxml"
    )
from pathlib import Path
from urllib.parse import urlparse, urljoin

import requests
import toml
from tqdm import tqdm

# Conditionally import ollama if available
try:
    import ollama

    OLLAMA_AVAILABLE = True
except ImportError:
    OLLAMA_AVAILABLE = False
    logging.warning(
        "ollama package not available. Only OpenAI-compatible API mode will work."
    )


logging.basicConfig(
    level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)

DEFAULT_EMBEDDING_MODEL_NAME = "nomic-embed-text:v1.5"


def run_embed(input_text: str, model: str = DEFAULT_EMBEDDING_MODEL_NAME):
    """
    Gets an embedding using Ollama directly.
    """
    if not OLLAMA_AVAILABLE:
        raise RuntimeError(
            "Ollama package is not available. Install it with: uv pip install ollama"
        )

    ollama_response = ollama.embed(model, input_text)
    if not ollama_response:
        logger.error("Failed to get a response from Ollama.")
        return None
    return ollama_response.embeddings[0]


def get_embedding(text, api_base, api_key, model, session=None):
    """
    Gets an embedding for the given text using an OpenAI-compatible API.
    """
    headers = {
        "Content-Type": "application/json",
    }
    if api_key and api_key != "ollama":
        headers["Authorization"] = f"Bearer {api_key}"

    data = {"model": model, "input": text}

    try:
        req_func = session.post if session else requests.post
        with req_func(
            f"{api_base}/embeddings", headers=headers, json=data, timeout=30, stream=True
        ) as response:
            response.raise_for_status()

            # Security: enforce a 10MB limit on the response
            max_size = 10 * 1024 * 1024
            content_chunks = []
            current_size = 0
            for chunk in response.iter_content(chunk_size=8192):
                if chunk:
                    content_chunks.append(chunk)
                    current_size += len(chunk)
                    if current_size > max_size:
                        logger.error(f"Error getting embedding: Response exceeds limit {max_size}")
                        return None

            full_content = b"".join(content_chunks)
            embedding_data = json.loads(full_content)
            return embedding_data["data"][0]["embedding"]
    except requests.exceptions.RequestException as e:
        logger.error(f"Error getting embedding: {e}")
        return None
    except Exception as e:
        logger.error(f"Error getting embedding: Failed to process response: {e}")
        return None


def decode_page_content(content: bytes, content_type: str, response) -> str:
    """Decode fetched bytes, honoring HTTP charset, then XML declarations.

    requests reports ISO-8859-1 for text/* responses without a charset, which
    would silently corrupt UTF-8 pages; UTF-8 is the safer web default. XML
    families may declare their own encoding in the prolog instead.
    """
    if "charset=" in content_type:
        return content.decode(response.encoding or "utf-8", errors="replace")
    declaration = re.search(rb'encoding=["\']([A-Za-z0-9._-]+)["\']', content[:200])
    if declaration:
        return content.decode(declaration.group(1).decode("ascii"), errors="replace")
    return content.decode("utf-8", errors="replace")


def get_page_content(
    url, base_url, max_size=10 * 1024 * 1024, max_redirects=5, session=None, as_bytes=False
):  # 10MB limit
    """
    Fetches the text content of a web page with a size limit and safe redirect following.
    """
    current_url = url
    redirect_count = 0

    while redirect_count < max_redirects:
        try:
            # Security: Disable redirects to prevent SSRF, handle manually
            req_func = session.get if session else requests.get

            with req_func(
                current_url, timeout=30, stream=True, allow_redirects=False
            ) as response:
                # Check for redirects
                if response.is_redirect:
                    redirect_count += 1
                    location = response.headers.get("Location")
                    if not location:
                        logger.warning(
                            f"Skipping {current_url}: Redirect without Location header"
                        )
                        return None

                    # Resolve relative redirects
                    next_url = urljoin(current_url, location)

                    # Security Check: Ensure next_url starts with base_url (SSRF protection)
                    if not next_url.startswith(base_url):
                        logger.warning(
                            f"Skipping {current_url}: Redirect to external/forbidden URL {next_url}"
                        )
                        return None

                    # Strict prefix check to prevent domain confusion (e.g. localhost:3000.evil.com)
                    if len(next_url) > len(base_url):
                        next_char = next_url[len(base_url)]
                        if (
                            not base_url.endswith("/")
                            and next_char != "/"
                            and next_char != "?"
                            and next_char != "#"
                        ):
                            logger.warning(
                                f"Skipping {current_url}: Potential prefix match attack: {next_url} vs {base_url}"
                            )
                            return None

                    logger.debug(f"Following redirect: {current_url} -> {next_url}")
                    current_url = next_url
                    continue

                response.raise_for_status()

                # Security Check: Verify Content-Type
                content_type = response.headers.get("Content-Type", "").lower()
                # Split to handle charset (e.g. text/html; charset=utf-8)
                mime_type = content_type.split(";")[0].strip()

                allowed_types = [
                    "text/html",
                    "application/xml",
                    "text/xml",
                    "application/xhtml+xml",
                    "application/rss+xml",
                    "application/atom+xml",
                ]

                if mime_type not in allowed_types:
                    logger.warning(
                        f"Skipping {current_url}: Invalid Content-Type {content_type}"
                    )
                    return None

                # Check Content-Length if available
                if "Content-Length" in response.headers:
                    try:
                        content_length = int(response.headers["Content-Length"])
                        if content_length > max_size:
                            logger.warning(
                                f"Skipping {url}: Content-Length {content_length} exceeds limit {max_size}"
                            )
                            return None
                    except (ValueError, TypeError):
                        pass  # Ignore invalid Content-Length

                content_chunks = []
                current_size = 0
                for chunk in response.iter_content(chunk_size=8192):
                    if chunk:
                        content_chunks.append(chunk)
                        current_size += len(chunk)
                        if current_size > max_size:
                            logger.warning(
                                f"Skipping {url}: Content size exceeds limit {max_size}"
                            )
                            return None
                content = b"".join(content_chunks)
                # The sitemap parser needs original bytes to honor XML encoding declarations.
                if as_bytes:
                    return content
                return decode_page_content(content, content_type, response)

        except requests.exceptions.RequestException as e:
            logger.error(f"Error fetching page content from {url}: {e}")
            return None

    logger.warning(f"Skipping {url}: Too many redirects ({max_redirects})")
    return None


def url_to_file_path(
    url: str, base_url: str, embeddings_dir: str = "embeddings"
) -> Path:
    """
    Converts a URL to a file path following the pattern:
    https://5l-labs.com/blog/my-post -> ./embeddings/blog/my-post.embedding.json
    """
    # Parse the URL to get just the path component
    parsed = urlparse(url)
    url_path = parsed.path.lstrip("/")

    # If empty (root path), use "index"
    if not url_path or url_path == "/":
        url_path = "index"

    # Remove .html extension if present
    if url_path.endswith(".html"):
        url_path = url_path[:-5]

    # Remove trailing slash
    url_path = url_path.rstrip("/")

    # Create the full path
    file_path = Path(embeddings_dir) / f"{url_path}.embedding.json"

    return file_path


def resolve_fetch_url(
    original_url: str, replacement_base: str, target_base: str
) -> str:
    """
    Safely resolves the fetch URL by replacing the base URL.
    Validates that the original URL starts with the replacement base
    and that the resulting URL strictly starts with the target base.
    """
    if not original_url.startswith(replacement_base):
        logger.warning(
            f"URL {original_url} does not start with expected base {replacement_base}"
        )
        return None

    # Calculate the relative part
    relative_path = original_url[len(replacement_base) :]

    fetch_url = target_base + relative_path

    # Security Check: Ensure fetch_url actually starts with target_base
    if not fetch_url.startswith(target_base):
        logger.warning(
            f"Resolved URL {fetch_url} does not start with target base {target_base}"
        )
        return None

    # Strict prefix check to prevent domain confusion (e.g. localhost:3000.evil.com)
    if len(fetch_url) > len(target_base):
        next_char = fetch_url[len(target_base)]
        if (
            not target_base.endswith("/")
            and next_char != "/"
            and next_char != "?"
            and next_char != "#"
        ):
            logger.warning(
                f"Potential prefix match attack: {fetch_url} vs {target_base}"
            )
            return None

    return fetch_url


def save_embedding(
    url: str,
    embedding: list,
    model: str,
    base_url: str,
    embeddings_dir: str = "embeddings",
    content_hash: str = None,
):
    """
    Saves an individual embedding to a file based on the URL path.
    """
    file_path = url_to_file_path(url, base_url, embeddings_dir)

    # Security check: Prevent path traversal
    try:
        # Resolve both paths to absolute paths to compare
        # Note: file_path might not exist yet, but we resolve the path string
        abs_file_path = file_path.resolve()
        abs_embeddings_dir = Path(embeddings_dir).resolve()

        # Check if the file path is within the embeddings directory
        # relative_to checks containment and handles path separators correctly
        abs_file_path.relative_to(abs_embeddings_dir)
    except Exception as e:
        logger.error(f"Security check failed for {url}: {e}")
        raise ValueError(f"Security check failed: Path traversal detected for {url}")

    # Create directory structure if it doesn't exist
    file_path.parent.mkdir(parents=True, exist_ok=True)

    # Create the embedding data structure
    embedding_data = {
        "version": "1.0",
        "metadata": {"generated": datetime.now().isoformat(), "model": model},
        "content": [
            {
                "uri": url,
                "embeddings": [
                    {"model": model, "dimensions": len(embedding), "vector": embedding}
                ],
            }
        ],
    }

    if content_hash:
        embedding_data["metadata"]["content_hash"] = content_hash

    # Write to file
    with open(file_path, "w") as f:
        json.dump(embedding_data, f, indent=2)

    logger.debug(f"Saved embedding to {file_path}")
    return file_path


def main():
    # Configuration from config.toml
    config = toml.load("scripts/config.toml")
    settings = config.get("settings", {})

    # Environment variables override config file
    model = os.environ.get(
        "EMBEDDING_MODEL", settings.get("model", "nomic-embed-text:v1.5")
    )
    api_base = os.environ.get(
        "OPENAI_API_BASE",
        settings.get("embedding_api_url", "http://localhost:11434/v1"),
    )
    embedding_content_base_url = settings.get(
        "embedding_content_base_url", "http://localhost:3000"
    )
    replacement_base_url = settings.get("replacement_base_url", "https://5l-labs.com")
    embeddings_dir = settings.get("embeddings_dir", "embeddings")

    api_key = os.environ.get("OPENAI_API_KEY", "ollama")

    # Get sitemap
    sitemap_url = embedding_content_base_url + "/sitemap.xml"
    logger.info(f"Fetching sitemap from {sitemap_url}...")

    with requests.Session() as session:
        sitemap_content = get_page_content(
            sitemap_url, embedding_content_base_url, session=session, as_bytes=True
        )

    if not sitemap_content:
        logger.error(f"Failed to fetch sitemap from {sitemap_url}")
        logger.error("Build with npm run build, then run npm run serve -- --port 3000")
        return

    try:
        # Parse XML from string
        root = ET.fromstring(sitemap_content)
    except ET.ParseError as e:
        logger.error(f"Error: Could not parse sitemap XML: {e}")
        return

    # Extract URLs from sitemap
    urls = [
        elem.text
        for elem in root.findall(".//{http://www.sitemaps.org/schemas/sitemap/0.9}loc")
    ]

    if not urls:
        logger.warning("No URLs found in sitemap")
        return

    # Fail fast when the sitemap origin and replacement_base_url disagree, instead of
    # silently skipping every URL (e.g. sitemap uses www.5l-labs.com but the config
    # recorded the apex domain). Compare parsed origins so lookalike suffix hosts
    # (site.test.evil) cannot pass a plain prefix check.
    base_origin = urlparse(replacement_base_url)
    if not any(
        (urlparse(u).scheme, urlparse(u).netloc) == (base_origin.scheme, base_origin.netloc)
        for u in urls
    ):
        logger.error(
            f"No sitemap URLs share the origin of replacement_base_url '{replacement_base_url}'. "
            "Set replacement_base_url in scripts/config.toml to the site URL used by the "
            "built sitemap (see url in docusaurus.config.js, e.g. https://www.5l-labs.com)."
        )
        sys.exit(1)

    logger.info(f"Found {len(urls)} URLs in sitemap")

    # Process each URL
    success_count = 0
    skipped_count = 0
    error_count = 0

    abs_embeddings_dir = Path(embeddings_dir).resolve()

    with requests.Session() as session:
        for url in tqdm(urls, desc="Generating embeddings"):
            # Resolve the fetch URL safely
            fetch_url = resolve_fetch_url(
                url, replacement_base_url, embedding_content_base_url
            )

            if not fetch_url:
                logger.warning(f"Skipping {url} - failed to resolve fetch URL safely")
                error_count += 1
                continue

            # Verify containment first so a malformed URL can't probe arbitrary filesystem paths.
            expected_file_path = url_to_file_path(url, replacement_base_url, embeddings_dir)
            try:
                expected_file_path.resolve().relative_to(abs_embeddings_dir)
            except ValueError:
                logger.warning(f"Skipping {url} - resolved path escapes embeddings dir")
                error_count += 1
                continue

            logger.debug(f"Processing {fetch_url}...")

            content = get_page_content(
                fetch_url, embedding_content_base_url, session=session
            )
            if not content:
                logger.warning(f"Skipping {url} - failed to fetch content")
                error_count += 1
                continue

            content_hash = hashlib.sha256(content.encode('utf-8')).hexdigest()

            # Security Fix: Hash content to prevent stale embeddings leaking data
            if expected_file_path.exists():
                try:
                    with open(expected_file_path, 'r') as f:
                        existing_data = json.load(f)
                    metadata = existing_data.get("metadata", {})
                    if metadata.get("content_hash") == content_hash and metadata.get("model") == model:
                        logger.debug(f"Skipping {url} - embedding already exists and content is unchanged")
                        skipped_count += 1
                        continue
                except Exception as e:
                    logger.debug(f"Failed to read/parse existing embedding for {url}: {e}")

            embedding = get_embedding(
                content, api_base, api_key, model, session=session
            )
            if not embedding:
                logger.warning(f"Skipping {url} - failed to generate embedding")
                error_count += 1
                continue

            # Save individual embedding file
            try:
                save_embedding(
                    url, embedding, model, replacement_base_url, embeddings_dir, content_hash
                )
                success_count += 1
            except Exception as e:
                logger.error(f"Error saving embedding for {url}: {e}")
                error_count += 1

    logger.info("\nEmbedding generation complete!")
    logger.info(f"Successfully generated: {success_count}")
    logger.info(f"Skipped (already existed): {skipped_count}")
    logger.info(f"Errors: {error_count}")
    logger.info(f"Output directory: {embeddings_dir}/")


if __name__ == "__main__":
    main()
