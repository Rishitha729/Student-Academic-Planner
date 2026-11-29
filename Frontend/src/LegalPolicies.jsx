import './policies.css'

export const POLICY_VERSION = '2026-11-29'

const policies = {
  privacy: {
    title: 'Privacy Policy',
    intro: 'This policy describes how the Studyspace student project handles information when you use the planner and its optional Chrome focus extension.',
    sections: [
      {
        heading: 'Information the app uses',
        body: 'Account details include your name and email address. When an account is created, Studyspace records the date and version of the policies accepted. If you sign in with a password, the app stores a salted password hash, not your plain-text password. If you use Google sign-in, Google provides an identity credential that the Auth service verifies; Studyspace stores your name and verified email address, not your Google password.',
      },
      {
        heading: 'Your planner information',
        body: 'Subjects, assignments, study sessions, attendance records, goals, and notes you enter are stored in the project database and associated with your account. The app uses these records to show your planner and calculate progress summaries.',
      },
      {
        heading: 'Focus blocker information',
        body: 'Your selected website domains are saved in this browser profile. During a focus session, the Studyspace Chrome extension stores the selected domains and end time in Chrome extension storage and creates temporary browser rules. The extension does not collect your browsing history or page contents. It blocks selected domains in Chrome only; it does not block installed apps or other browsers. Pages already open may continue until you close them.',
      },
      {
        heading: 'Authentication and technical data',
        body: 'A signed seven-day login token is stored in this browser’s local storage. The API uses an IP-based rate-limit counter that expires after about one minute. Planner summaries may be cached briefly in Redis. The project’s server and hosting logs may also contain operational information.',
      },
      {
        heading: 'Password reset and service providers',
        body: 'When password-reset email is configured, the Auth service sends a reset link to the email address through the configured mail provider. In local development without SMTP, the reset link is printed in backend logs. Google processes sign-in credentials when you choose Google sign-in. The project operator and infrastructure providers may access data as needed to host and maintain the service.',
      },
      {
        heading: 'Storage and deletion',
        body: 'Account and planner records remain in the project database until removed by the project operator. You can edit your profile and delete individual planner records in the app, but this build does not provide a self-service account deletion or data-export tool. To request account or data deletion, contact the project administrator through the support contact supplied with your deployment.',
      },
      {
        heading: 'Your choices and questions',
        body: 'You can edit your profile, remove planner records, change your selected focus domains, and stop a focus session. For privacy questions or requests, contact the project administrator using the contact details supplied by your school or deployment. Do not enter highly sensitive information into this student-project demo.',
      },
    ],
  },
  terms: {
    title: 'User Policy (Terms of Use)',
    intro: 'By creating an account or using Studyspace, you agree to use this student project responsibly and understand its current limits.',
    sections: [
      {
        heading: 'Your account',
        body: 'Provide accurate account information, keep your sign-in details private, and tell the project administrator if you suspect someone has accessed your account. You are responsible for activity carried out using your account.',
      },
      {
        heading: 'Acceptable use',
        body: 'Use Studyspace for personal academic planning. Do not use it to break the law, interfere with the service, access another person’s data, or upload content you do not have permission to use. Avoid storing confidential or highly sensitive information in this demo.',
      },
      {
        heading: 'Your content',
        body: 'You retain responsibility for the information you enter, including course details, assignments, attendance, goals, and notes. You confirm that you have the right to provide that information for use in the planner.',
      },
      {
        heading: 'Focus blocker limits',
        body: 'Website blocking requires the Studyspace Chrome extension to be installed and enabled in the same Chrome profile as the app. It applies only to domains you select and only while a focus timer is active. It is not an operating-system blocker, does not block apps or other browsers, and may not interrupt a page that was already open. You remain responsible for checking that the extension is connected and the rules are active.',
      },
      {
        heading: 'Availability and changes',
        body: 'This is an educational project and may change, become unavailable, or contain errors. Keep your own copy of important academic information. The project does not guarantee uninterrupted service, error-free calculations, or that website blocking will prevent every way of reaching a site.',
      },
      {
        heading: 'Suspension and updates',
        body: 'The project operator may restrict access to protect the service or respond to misuse. These terms may change as the project develops; the latest version and its update date will be shown here.',
      },
    ],
  },
}

export function PolicyLinks({ onOpen, className = '' }) {
  return (
    <nav className={`policy-links ${className}`} aria-label="Policies">
      <a href="#privacy-policy" onClick={(event) => { event.preventDefault(); onOpen('privacy') }}>Privacy Policy</a>
      <span aria-hidden="true">·</span>
      <a href="#user-policy" onClick={(event) => { event.preventDefault(); onOpen('terms') }}>User Policy</a>
    </nav>
  )
}

export function LegalDialog({ policy, onClose }) {
  if (!policy) return null
  const content = policies[policy]
  if (!content) return null

  return (
    <div className="legal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="legal-dialog" role="dialog" aria-modal="true" aria-labelledby="legal-title">
        <header className="legal-header">
          <div>
            <p className="eyebrow">STUDYSPACE POLICIES</p>
            <h2 id="legal-title">{content.title}</h2>
            <small>Last updated November 29, 2026</small>
          </div>
          <button className="close-button" type="button" onClick={onClose} aria-label="Close policy">×</button>
        </header>
        <p className="legal-intro">{content.intro}</p>
        <div className="legal-content">
          {content.sections.map((section) => (
            <section key={section.heading}>
              <h3>{section.heading}</h3>
              <p>{section.body}</p>
            </section>
          ))}
        </div>
        <footer className="legal-footer">
          <span>Policy version {POLICY_VERSION}</span>
          <button className="primary-button compact" type="button" onClick={onClose}>Done</button>
        </footer>
      </section>
    </div>
  )
}


