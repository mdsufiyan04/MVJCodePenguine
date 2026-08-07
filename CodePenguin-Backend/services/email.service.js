const nodemailer = require("nodemailer");

// Transporter is created lazily to ensure env vars are loaded
let transporter = null;

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: "gmail",
      secure: true,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });
    console.log(`📧 Email transporter ready (${process.env.EMAIL_USER})`);
  }
  return transporter;
}

/**
 * Send OTP email to the specified address
 */
async function sendOtpEmail(email, otp) {
  const mailOptions = {
    from: `"CodePenguin Portal" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: `Your OTP Code: ${otp} — CodePenguin Portal`,
    text: `Your OTP for CodePenguin Portal is: ${otp}\n\nThis code expires in 5 minutes. Do not share it with anyone.`,
    html: `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px; background: #f8f9fa; border-radius: 12px;">
        <h2 style="color: #1a1a2e; margin-bottom: 8px;">Your One-Time Password</h2>
        <p style="color: #555; font-size: 14px; margin-bottom: 24px;">
          Use the code below to log in to the CodePenguin Placement Portal.
        </p>
        <div style="background: #1a1a2e; color: #fff; font-size: 32px; letter-spacing: 8px; text-align: center; padding: 16px 24px; border-radius: 8px; font-weight: bold;">
          ${otp}
        </div>
        <p style="color: #888; font-size: 12px; margin-top: 24px; text-align: center;">
          This code expires in <strong>5 minutes</strong>. Do not share it with anyone.
        </p>
      </div>
    `,
  };

  console.log(`📤 Sending OTP to ${email}...`);
  const info = await getTransporter().sendMail(mailOptions);
  console.log(`✅ Email sent! Message ID: ${info.messageId}`);
}

/**
 * Send demo request notification email to founders
 */
async function sendDemoNotificationEmail(demoRequest) {
  const { email, first_name, last_name, company_name, job_title, company_size, country, solution_interest, created_at } = demoRequest;

  const notifyEmails = ["garvlakhinagl@gmail.com", "vmeghashree1@gmail.com"];
  const formattedDate = new Date(created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });

  const mailOptions = {
    from: `"CodePenguin Leads" <${process.env.EMAIL_USER}>`,
    to: notifyEmails.join(", "),
    subject: `🐧 New Demo Request — ${company_name} (${first_name} ${last_name})`,
    text: `New demo request from ${first_name} ${last_name}\nEmail: ${email}\nCompany: ${company_name}\nJob Title: ${job_title}\nCompany Size: ${company_size}\nCountry: ${country}\nSolution: ${solution_interest}\nSubmitted: ${formattedDate}`,
    html: `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 580px; margin: 0 auto; background: #0f1117; border-radius: 12px; overflow: hidden;">
        <div style="background: linear-gradient(135deg, #0ea5e9, #6366f1); padding: 24px 32px;">
          <h2 style="color: #fff; margin: 0; font-size: 20px;">🐧 New Demo Request</h2>
          <p style="color: rgba(255,255,255,0.85); margin: 4px 0 0; font-size: 14px;">${formattedDate}</p>
        </div>
        <div style="padding: 24px 32px; color: #e2e8f0;">
          <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
            <tr>
              <td style="padding: 10px 0; color: #94a3b8; width: 130px;">Name</td>
              <td style="padding: 10px 0; font-weight: 600;">${first_name} ${last_name}</td>
            </tr>
            <tr>
              <td style="padding: 10px 0; color: #94a3b8;">Email</td>
              <td style="padding: 10px 0;"><a href="mailto:${email}" style="color: #38bdf8; text-decoration: none;">${email}</a></td>
            </tr>
            <tr>
              <td style="padding: 10px 0; color: #94a3b8;">Company</td>
              <td style="padding: 10px 0; font-weight: 600;">${company_name}</td>
            </tr>
            <tr>
              <td style="padding: 10px 0; color: #94a3b8;">Job Title</td>
              <td style="padding: 10px 0;">${job_title}</td>
            </tr>
            <tr>
              <td style="padding: 10px 0; color: #94a3b8;">Company Size</td>
              <td style="padding: 10px 0;">${company_size}</td>
            </tr>
            <tr>
              <td style="padding: 10px 0; color: #94a3b8;">Country</td>
              <td style="padding: 10px 0;">${country}</td>
            </tr>
            <tr>
              <td style="padding: 10px 0; color: #94a3b8;">Solution Interest</td>
              <td style="padding: 10px 0; color: #34d399; font-weight: 600;">${solution_interest}</td>
            </tr>
          </table>
        </div>
        <div style="padding: 16px 32px; background: #1a1d2e; text-align: center;">
          <p style="color: #64748b; font-size: 12px; margin: 0;">CodePenguin Lead Notification System</p>
        </div>
      </div>
    `,
  };

  console.log(`📤 Sending demo notification for ${company_name}...`);
  const info = await getTransporter().sendMail(mailOptions);
  console.log(`✅ Demo notification sent! Message ID: ${info.messageId}`);
}

/**
 * Send "request institutional access" email to a demo lead
 * Triggered when admin marks demo request status as 'completed'
 */
async function sendDemoCompletedEmail({ email, first_name, last_name, company_name }) {
  const requestAccessUrl = `${process.env.FRONTEND_URL || "https://codepenguin.tech"}/request-access`;

  const mailOptions = {
    from: `"CodePenguin" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: `Next Step: Request Institutional Access — CodePenguin`,
    html: `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 560px; margin: 0 auto; background: #0f1117; border-radius: 12px; overflow: hidden;">
        <div style="background: linear-gradient(135deg, #0ea5e9, #6366f1); padding: 28px 32px;">
          <h2 style="color: #fff; margin: 0; font-size: 22px;">🐧 CodePenguin</h2>
          <p style="color: rgba(255,255,255,0.85); margin: 6px 0 0; font-size: 14px;">Your next step is ready</p>
        </div>
        <div style="padding: 28px 32px; color: #e2e8f0;">
          <p style="margin: 0 0 16px;">Dear <strong>${first_name} ${last_name}</strong>,</p>
          <p style="margin: 0 0 16px;">
            Thank you for your interest in <strong>CodePenguin</strong>! We're ready to set up
            institutional access for <strong>${company_name}</strong>.
          </p>
          <p style="margin: 0 0 24px;">
            Please click the button below to complete your <strong>Institutional Access Request</strong>.
            Once approved, you'll receive an invite to create your Super Admin account.
          </p>
          <div style="text-align: center; margin-bottom: 28px;">
            <a href="${requestAccessUrl}"
               style="display: inline-block; padding: 14px 28px; background: linear-gradient(135deg, #0ea5e9, #6366f1); color: #fff; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 15px; letter-spacing: 0.3px;">
              Request Institutional Access
            </a>
          </div>
          <p style="color: #94a3b8; font-size: 13px; margin: 0;">
            Questions? Reply to this email and our team will help you out.
          </p>
        </div>
        <div style="padding: 16px 32px; background: #1a1d2e; text-align: center;">
          <p style="color: #64748b; font-size: 12px; margin: 0;">– Team CodePenguin &nbsp;|&nbsp; <a href="https://codepenguin.tech" style="color: #38bdf8; text-decoration: none;">codepenguin.tech</a></p>
        </div>
      </div>
    `,
  };

  console.log(`📤 Sending demo-completed email to ${email} (${company_name})...`);
  const info = await getTransporter().sendMail(mailOptions);
  console.log(`✅ Demo-completed email sent! Message ID: ${info.messageId}`);
}

/**
 * Send super-admin invite email to newly approved org contact
 */
async function sendInviteEmail({ to, contactName, orgName, inviteLink }) {
  const mailOptions = {
    from: `"CodePenguin" <${process.env.EMAIL_USER}>`,
    to,
    subject: "Action Required: Set Up Your CodePenguin Organization Account",
    html: `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 560px; margin: 0 auto; background: #0f1117; border-radius: 12px; overflow: hidden;">
        <div style="background: linear-gradient(135deg, #0ea5e9, #6366f1); padding: 28px 32px;">
          <h2 style="color: #fff; margin: 0; font-size: 22px;">🐧 CodePenguin</h2>
          <p style="color: rgba(255,255,255,0.85); margin: 6px 0 0; font-size: 14px;">Institutional Access Approved</p>
        </div>
        <div style="padding: 28px 32px; color: #e2e8f0;">
          <p style="margin: 0 0 16px;">Dear <strong>${contactName}</strong>,</p>
          <p style="margin: 0 0 16px;">
            Your institutional access request for <strong>${orgName}</strong> has been <span style="color: #34d399; font-weight: 600;">approved</span>.
          </p>
          <p style="margin: 0 0 24px;">
            Please click the button below to create your <strong>Super Admin account</strong> and complete the setup of your organization on CodePenguin.
          </p>
          <div style="text-align: center; margin-bottom: 28px;">
            <a href="${inviteLink}"
               style="display: inline-block; padding: 14px 28px; background: linear-gradient(135deg, #0ea5e9, #6366f1); color: #fff; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 15px; letter-spacing: 0.3px;">
              Create Organization Account
            </a>
          </div>
          <p style="color: #94a3b8; font-size: 13px; margin: 0;">
            ⏳ This link will expire in <strong style="color: #e2e8f0;">24 hours</strong>. Do not share it with anyone.
          </p>
        </div>
        <div style="padding: 16px 32px; background: #1a1d2e; text-align: center;">
          <p style="color: #64748b; font-size: 12px; margin: 0;">– Team CodePenguin &nbsp;|&nbsp; <a href="https://codepenguin.tech" style="color: #38bdf8; text-decoration: none;">codepenguin.tech</a></p>
        </div>
      </div>
    `,
  };

  console.log(`📤 Sending invite email to ${to} for org: ${orgName}...`);
  const info = await getTransporter().sendMail(mailOptions);
  console.log(`✅ Invite email sent! Message ID: ${info.messageId}`);
}

/**
 * Send admin invite email — used when a super_admin invites someone as admin
 */
async function sendAdminInviteEmail({ to, inviterName, orgName, inviteLink, department, roleLabel = 'Admin' }) {
  const deptLine = department ? `<br/>Department: <strong style="color: #38bdf8;">${department}</strong>` : '';
  const mailOptions = {
    from: `"CodePenguin" <${process.env.EMAIL_USER}>`,
    to,
    subject: `You've been invited to join ${orgName} as a ${roleLabel} — CodePenguin`,
    html: `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 560px; margin: 0 auto; background: #0f1117; border-radius: 12px; overflow: hidden;">
        <div style="background: linear-gradient(135deg, #0ea5e9, #6366f1); padding: 28px 32px;">
          <h2 style="color: #fff; margin: 0; font-size: 22px;">🐧 CodePenguin</h2>
          <p style="color: rgba(255,255,255,0.85); margin: 6px 0 0; font-size: 14px;">${roleLabel} Invitation</p>
        </div>
        <div style="padding: 28px 32px; color: #e2e8f0;">
          <p style="margin: 0 0 16px;">Hello,</p>
          <p style="margin: 0 0 16px;">
            <strong>${inviterName}</strong> has invited you to join <strong>${orgName}</strong> as a <span style="color: #f59e0b; font-weight: 600;">${roleLabel}</span> on CodePenguin.${deptLine}
          </p>
          <p style="margin: 0 0 24px;">
            Click the button below to accept the invitation and set up your account.
          </p>
          <div style="text-align: center; margin-bottom: 28px;">
            <a href="${inviteLink}"
               style="display: inline-block; padding: 14px 28px; background: linear-gradient(135deg, #0ea5e9, #6366f1); color: #fff; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 15px; letter-spacing: 0.3px;">
              Accept Invitation
            </a>
          </div>
          <p style="color: #94a3b8; font-size: 13px; margin: 0;">
            ⏳ This link will expire in <strong style="color: #e2e8f0;">7 days</strong>. Do not share it with anyone.
          </p>
        </div>
        <div style="padding: 16px 32px; background: #1a1d2e; text-align: center;">
          <p style="color: #64748b; font-size: 12px; margin: 0;">– Team CodePenguin &nbsp;|&nbsp; <a href="https://codepenguin.tech" style="color: #38bdf8; text-decoration: none;">codepenguin.tech</a></p>
        </div>
      </div>
    `,
  };

  console.log(`📤 Sending ${roleLabel} invite to ${to} for org: ${orgName}...`);
  const info = await getTransporter().sendMail(mailOptions);
  console.log(`✅ ${roleLabel} invite email sent! Message ID: ${info.messageId}`);
}

module.exports = {
  sendOtpEmail,
  sendDemoNotificationEmail,
  sendDemoCompletedEmail,
  sendInviteEmail,
  sendAdminInviteEmail,
};

