import React, { useState } from 'react';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import homepageConfig from '../config/homepage';
import styles from './inquiry.module.css';

// To wire up form submission, create a free account at https://formspree.io,
// create a form, and replace null with your form ID string e.g. 'xpwzabcd'
const FORMSPREE_ID = null;

const INITIAL = { name: '', email: '', phone: '', message: '', smsConsent: false };

export default function Inquiry() {
  const [fields, setFields] = useState(INITIAL);
  const [status, setStatus] = useState('idle'); // idle | submitting | success | email-ready | error
  const [emailUrl, setEmailUrl] = useState('');

  const set = (key) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setFields(prev => ({ ...prev, [key]: value }));
    if (status === 'email-ready') setStatus('idle');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus('submitting');

    if (FORMSPREE_ID) {
      try {
        const res = await fetch(`https://formspree.io/f/${FORMSPREE_ID}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            name: fields.name,
            email: fields.email,
            phone: fields.phone || '(not provided)',
            message: fields.message,
            sms_consent: fields.smsConsent ? 'Yes — consented to SMS' : 'No',
          }),
        });
        setStatus(res.ok ? 'success' : 'error');
      } catch {
        setStatus('error');
      }
    } else {
      // Fallback: open email client with pre-filled body
      const body = encodeURIComponent(
        `Name: ${fields.name}\nEmail: ${fields.email}\nPhone: ${fields.phone || 'N/A'}\n\n${fields.message}\n\nSMS consent: ${fields.smsConsent ? 'Yes' : 'No'}`
      );
      // Offer an explicit link: opening an email client is not delivery confirmation.
      setEmailUrl(`mailto:${homepageConfig.contactInfo.email}?subject=Consulting%20Inquiry&body=${body}`);
      setStatus('email-ready');
    }
  };

  if (status === 'success') {
    return (
      <Layout title="Inquiry sent — 5L Labs">
        <main className={styles.page}>
          <div className={styles.success}>
            <div className={styles.successIcon}>✓</div>
            <h1>Got it.</h1>
            <p>We'll be in touch at <strong>{fields.email}</strong>.</p>
            <p className={styles.muted}>We take on 1–2 engagements per quarter — expect a response within a few business days.</p>
            <Link to="/" className={styles.backLink}><><span aria-hidden="true">←</span> back to home</></Link>
          </div>
        </main>
      </Layout>
    );
  }

  return (
    <Layout
      title="Start an Inquiry — 5L Labs"
      description="Get in touch about consulting engagements. Private ML, on-device inference, and IoT architecture."
    >
      <main className={styles.page}>
        <div className={styles.header}>
          <div className={styles.label}>~/consulting/inquire</div>
          <h1 className={styles.title}>Start an inquiry</h1>
          <p className={styles.subtitle}>
            We take <strong>1–2 engagements per quarter</strong>. Current availability:{' '}
            <span className={styles.availability}>{homepageConfig.consulting.availability}</span>.
          </p>
        </div>

        <form className={styles.form} onSubmit={handleSubmit}>

          <div className={styles.row}>
            <label className={styles.fieldLabel} htmlFor="name">Name *</label>
            <input
              id="name"
              className={styles.input}
              type="text"
              value={fields.name}
              onChange={set('name')}
              required
              autoComplete="name"
              maxLength={100}
            />
          </div>

          <div className={styles.row}>
            <label className={styles.fieldLabel} htmlFor="email">Email *</label>
            <input
              id="email"
              className={styles.input}
              type="email"
              value={fields.email}
              onChange={set('email')}
              required
              autoComplete="email"
              maxLength={100}
            />
          </div>

          <div className={styles.row}>
            <label className={styles.fieldLabel} htmlFor="phone">
              Phone <span className={styles.optional}>(optional)</span>
            </label>
            <input
              id="phone"
              className={styles.input}
              type="tel"
              value={fields.phone}
              onChange={set('phone')}
              autoComplete="tel"
              placeholder="+1 (555) 000-0000"
              maxLength={20}
            />
          </div>

          <div className={styles.row}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <label className={styles.fieldLabel} htmlFor="message">Tell us about your project *</label>
              <span id="message-count" className={styles.optional} aria-live="polite">
                {fields.message.length} / 1000
              </span>
            </div>
            <textarea
              id="message"
              className={styles.textarea}
              value={fields.message}
              onChange={set('message')}
              required
              rows={6}
              placeholder="What are you trying to build? What's the data sensitivity? Timeline?"
              maxLength={1000}
              aria-describedby="message-count"
            />
          </div>

          {/* SMS permission is separate from submitting an inquiry. */}
          <div className={styles.consentRow}>
            <input
              id="smsConsent"
              className={styles.checkbox}
              type="checkbox"
              checked={fields.smsConsent}
              onChange={set('smsConsent')}
            />
            <label htmlFor="smsConsent" className={styles.consentLabel}>
              (Optional) I agree to receive SMS messages from 5L Labs regarding my inquiry and project
              updates at the phone number provided. Message &amp; data rates may apply.
              Message frequency varies. Reply <strong>STOP</strong> to opt out at any time,{' '}
              <strong>HELP</strong> for help. View our{' '}
              <Link to="/privacy-policy">Privacy Policy</Link>.
            </label>
          </div>

          {status === 'email-ready' && (
            <div role="status" className={styles.notice}>
              <p>Your inquiry has not been sent. Open your email app, review the draft, and send it there.</p>
              <a href={emailUrl}>Open email draft</a>
              <p>If no email app opens, copy your message from the form and email {homepageConfig.contactInfo.email}. Your entries stay here.</p>
            </div>
          )}

          {status === 'error' && (
            <div className={styles.errorMsg} role="alert">
              Something went wrong. Please email us directly at{' '}
              <a href={`mailto:${homepageConfig.contactInfo.email}`}>
                {homepageConfig.contactInfo.email}
              </a>.
            </div>
          )}

          <button
            type="submit"
            className={styles.submit}
            disabled={status === 'submitting'}
          >
            {status === 'submitting' ? (<><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className={styles.spinner} aria-hidden="true"><circle cx="12" cy="12" r="10" strokeOpacity="0.25" /><path d="M12 2a10 10 0 0 1 10 10" /></svg>Sending…</>) : (<>{FORMSPREE_ID ? './send-inquiry' : 'Prepare email draft'} <span aria-hidden="true">→</span></>)}
          </button>

        </form>

        <div className={styles.footer}>
          <span className={styles.muted}>Or reach us directly:</span>{' '}
          <a href={`mailto:${homepageConfig.contactInfo.email}`}>
            {homepageConfig.contactInfo.email}
          </a>
        </div>
      </main>
    </Layout>
  );
}
