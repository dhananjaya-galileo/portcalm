export interface ArrivalLetterDieEmailParams {
  arrivalDate: string; // e.g. "8th October 2026"
  signatoryName?: string;
  signatoryTitle?: string;
  signatoryPhone?: string;
}

export function generateArrivalLetterDieEmail(params: ArrivalLetterDieEmailParams): {
  subject: string;
  html: string;
  text: string;
} {
  const arrivalDate = params.arrivalDate;
  const signatoryName = params.signatoryName;
  const signatoryTitle =
    params.signatoryTitle || "Executive - HR Strategy and Projects";
  const signatoryPhone = params.signatoryPhone || "+94 77 142 4394";

  const subject = `Arrival of Foreign Employees – ${arrivalDate}`;

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: Arial, sans-serif; font-size: 14px; line-height: 1.6; color: #333333; margin: 0; padding: 15px; }
    p { margin: 0 0 14px 0; }
    .signature { margin-top: 24px; color: #222222; }
    .footer { margin-top: 18px; font-size: 13px; color: #555555; }
    a { color: #0066cc; text-decoration: none; }
  </style>
</head>
<body>
  <p>Dear Sir,</p>
  <p>Please find attached herewith the arrival details of our foreign employees for <strong>${arrivalDate}</strong>.</p>
  <p>We would be grateful for your kind assistance in facilitating a smooth and efficient arrival and immigration process for them.</p>
  <p>Should you require any further information or clarification, please do not hesitate to contact us at your convenience.</p>
  <p>We sincerely appreciate your cooperation and support in this regard.</p>

  <div class="signature">
    <p>Thank you and best regards,<br/>
    <strong>${signatoryName}</strong><br/>
    ${signatoryTitle}<br/>
    Port City BPO (Pvt) Ltd<br/>
    (PCC 00289735)</p>
  </div>

  <div class="footer">
    <p>Mobile : ${signatoryPhone}<br/>
    <a href="https://www.portcitybpo.lk">www.portcitybpo.lk</a><br/>
    Office: Port City BPO (Pvt) Ltd<br/>
    2nd Floor, Aitken Spence Tower 2, No 315,<br/>
    Vauxhall Street Colombo 02, 00200 Sri Lanka.</p>
  </div>
</body>
</html>
  `.trim();

  const text = `Dear Sir,

Please find attached herewith the arrival details of our foreign employees for ${arrivalDate}.

We would be grateful for your kind assistance in facilitating a smooth and efficient arrival and immigration process for them.

Should you require any further information or clarification, please do not hesitate to contact us at your convenience.

We sincerely appreciate your cooperation and support in this regard.

Thank you and best regards,
${signatoryName}
${signatoryTitle}
Port City BPO (Pvt) Ltd
(PCC 00289735)

Mobile : ${signatoryPhone}
www.portcitybpo.lk
Office: Port City BPO (Pvt) Ltd
2nd Floor, Aitken Spence Tower 2, No 315,
Vauxhall Street Colombo 02, 00200 Sri Lanka.`;

  return { subject, html, text };
}

export interface ArrivalConfirmationReminderParams {
  recipientName?: string;
  personName: string;
  arrivalDate: string;
  flightNumber?: string | null;
  arrivalTime?: string | null;
  actionUrl: string;
  isOverdue?: boolean;
}

export function generateArrivalConfirmationReminderEmail(
  params: ArrivalConfirmationReminderParams,
): { subject: string; html: string; text: string } {
  const { personName, arrivalDate, flightNumber, arrivalTime, actionUrl, isOverdue } =
    params;

  const subject = isOverdue
    ? `URGENT: Candidate Arrival Not Yet Confirmed – ${personName}`
    : `Reminder: Please Confirm Arrival – ${personName} (${arrivalDate})`;

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: Arial, sans-serif; font-size: 14px; line-height: 1.6; color: #333333; padding: 20px; }
    .card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; max-width: 600px; }
    .button { display: inline-block; background-color: #2563eb; color: #ffffff !important; padding: 10px 20px; border-radius: 6px; text-decoration: none; font-weight: bold; margin-top: 16px; }
    .details { background-color: #f8fafc; border-left: 4px solid #2563eb; padding: 12px 16px; margin: 16px 0; }
  </style>
</head>
<body>
  <div class="card">
    <p>Dear Division ER,</p>
    <p>${isOverdue
      ? `The scheduled arrival date for <strong>${personName}</strong> was yesterday (${arrivalDate}), but they have not yet been marked as <strong>Arrived</strong> in the system.`
      : `This is a reminder that <strong>${personName}</strong> is scheduled to arrive in Sri Lanka today (${arrivalDate}).`
    }</p>

    <div class="details">
      <p><strong>Name:</strong> ${personName}</p>
      <p><strong>Arrival Date:</strong> ${arrivalDate}</p>
      ${flightNumber ? `<p><strong>Flight:</strong> ${flightNumber}</p>` : ""}
      ${arrivalTime ? `<p><strong>Arrival Time:</strong> ${arrivalTime}</p>` : ""}
    </div>

    <p>Please log in to the portal and mark them as <strong>"Arrived"</strong> once confirmed.</p>

    <a href="${actionUrl}" class="button">View & Mark as Arrived</a>

    <p style="margin-top: 24px; font-size: 12px; color: #64748b;">
      Port City BPO Onboarding & Visa Operations
    </p>
  </div>
</body>
</html>
  `.trim();

  const text = `Dear Division ER,

${isOverdue
      ? `The scheduled arrival date for ${personName} was yesterday (${arrivalDate}), but they have not yet been marked as Arrived in the system.`
      : `This is a reminder that ${personName} is scheduled to arrive in Sri Lanka today (${arrivalDate}).`
    }

Details:
- Name: ${personName}
- Arrival Date: ${arrivalDate}
${flightNumber ? `- Flight: ${flightNumber}\n` : ""}${arrivalTime ? `- Arrival Time: ${arrivalTime}\n` : ""}

Please log in to the portal and mark them as "Arrived" once confirmed:
${actionUrl}

Port City BPO Onboarding & Visa Operations`;

  return { subject, html, text };
}

export interface ArrivalNotConfirmedNotificationParams {
  personName: string;
  arrivalDate: string;
  flightNumber?: string | null;
  actionUrl: string;
}

export function generateArrivalNotConfirmedEmail(
  params: ArrivalNotConfirmedNotificationParams,
): { subject: string; html: string; text: string } {
  const { personName, arrivalDate, flightNumber, actionUrl } = params;

  const subject = `Action Required: Arrival Not Confirmed – ${personName}`;

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: Arial, sans-serif; font-size: 14px; line-height: 1.6; color: #333333; padding: 20px; }
    .card { border: 1px solid #fed7aa; background-color: #fffaf0; border-radius: 8px; padding: 20px; max-width: 600px; }
    .button { display: inline-block; background-color: #ea580c; color: #ffffff !important; padding: 10px 20px; border-radius: 6px; text-decoration: none; font-weight: bold; margin-top: 16px; }
    .details { background-color: #ffffff; border: 1px solid #fed7aa; border-radius: 6px; padding: 12px 16px; margin: 16px 0; }
  </style>
</head>
<body>
  <div class="card">
    <h3 style="color: #c2410c; margin-top: 0;">Arrival Not Confirmed</h3>
    <p>The candidate/dependant <strong>${personName}</strong> was scheduled to arrive on <strong>${arrivalDate}</strong>, but arrival was not confirmed by Division ER.</p>

    <div class="details">
      <p><strong>Name:</strong> ${personName}</p>
      <p><strong>Scheduled Arrival Date:</strong> ${arrivalDate}</p>
      ${flightNumber ? `<p><strong>Flight:</strong> ${flightNumber}</p>` : ""}
      <p><strong>Current Status:</strong> <span style="color: #c2410c; font-weight: bold;">Arrival Not Confirmed</span></p>
    </div>

    <p>Division ER must update the new flight details and new health check booking details in the system. Once updated, a revised arrival letter will be generated.</p>

    <a href="${actionUrl}" class="button">Update Flight & HCU Details</a>

    <p style="margin-top: 24px; font-size: 12px; color: #64748b;">
      Port City BPO Onboarding & Visa Operations
    </p>
  </div>
</body>
</html>
  `.trim();

  const text = `Arrival Not Confirmed

The candidate/dependant ${personName} was scheduled to arrive on ${arrivalDate}, but arrival was not confirmed by Division ER.

Details:
- Name: ${personName}
- Scheduled Arrival Date: ${arrivalDate}
${flightNumber ? `- Flight: ${flightNumber}\n` : ""}
- Current Status: Arrival Not Confirmed

Division ER must update the new flight details and new health check booking details in the system:
${actionUrl}

Port City BPO Onboarding & Visa Operations`;

  return { subject, html, text };
}

