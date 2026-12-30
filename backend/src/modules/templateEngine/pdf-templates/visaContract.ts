export function visaContractTemplate(
  employeeName: string,
  portCalmLink: string,
  accessCode: string,
  additionalNotes?: string,
): string {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Visa Process Contract</title>
      <style>
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
          line-height: 1.6;
          color: #333;
          margin: 0;
          padding: 0;
          background-color: #f5f5f5;
        }
        .container {
          max-width: 600px;
          margin: 0 auto;
          background-color: #ffffff;
          border-radius: 8px;
          overflow: hidden;
          box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
        }
        .header {
          background: linear-gradient(135deg, #2c3e50 0%, #3498db 100%);
          color: white;
          padding: 30px 20px;
          text-align: center;
        }
        .header h1 {
          margin: 0;
          font-size: 24px;
          font-weight: 600;
        }
        .content {
          padding: 40px 30px;
        }
        .greeting {
          font-size: 16px;
          margin-bottom: 24px;
        }
        .section {
          margin-bottom: 30px;
        }
        .section-title {
          color: #2c3e50;
          font-size: 18px;
          font-weight: 600;
          margin-bottom: 15px;
          padding-bottom: 8px;
          border-bottom: 2px solid #f0f0f0;
        }
        .info-card {
          background: #f8f9fa;
          border-radius: 8px;
          padding: 20px;
          margin-bottom: 20px;
          border-left: 4px solid #3498db;
        }
        .info-item {
          margin-bottom: 12px;
        }
        .info-label {
          font-weight: 600;
          color: #2c3e50;
          display: block;
          margin-bottom: 4px;
          font-size: 14px;
        }
        .info-value {
          color: #333;
          font-size: 15px;
        }
        .access-code {
          display: inline-block;
          background: #2c3e50;
          color: white;
          padding: 8px 16px;
          border-radius: 6px;
          font-family: 'Courier New', monospace;
          font-size: 18px;
          letter-spacing: 2px;
          font-weight: bold;
          margin: 10px 0;
        }
        .button {
          display: inline-block;
          background: linear-gradient(135deg, #3498db 0%, #2c3e50 100%);
          color: white;
          text-decoration: none;
          padding: 14px 32px;
          border-radius: 6px;
          font-weight: 600;
          font-size: 16px;
          text-align: center;
          margin: 20px 0;
          transition: all 0.3s ease;
        }
        .button:hover {
          transform: translateY(-2px);
          box-shadow: 0 6px 12px rgba(52, 152, 219, 0.3);
        }
        .steps {
          background: #f8f9fa;
          border-radius: 8px;
          padding: 20px;
          margin: 25px 0;
        }
        .steps ol {
          margin: 0;
          padding-left: 20px;
        }
        .steps li {
          margin-bottom: 10px;
          color: #555;
        }
        .notes {
          background: #fffde7;
          border-left: 4px solid #ffc107;
          padding: 20px;
          border-radius: 6px;
          margin: 25px 0;
        }
        .notes-title {
          color: #ff9800;
          font-weight: 600;
          margin-bottom: 10px;
        }
        .footer {
          margin-top: 40px;
          padding-top: 30px;
          border-top: 1px solid #eee;
          color: #777;
          font-size: 14px;
          text-align: center;
        }
        .company-info {
          color: #999;
          font-size: 12px;
          margin-top: 20px;
        }
        @media (max-width: 600px) {
          .container {
            border-radius: 0;
          }
          .content {
            padding: 30px 20px;
          }
          .header h1 {
            font-size: 20px;
          }
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Visa Process Contract</h1>
        </div>
        
        <div class="content">
          <div class="greeting">
            Dear <strong>${employeeName}</strong>,
          </div>
          
          <p>Your visa process contract has been prepared and is attached to this email. Please review the important details below:</p>
          
          <div class="section">
            <div class="section-title">📋 Contract Access Details</div>
            <div class="info-card">
              <div class="info-item">
                <span class="info-label">PortCalm Access Link:</span>
                <div class="info-value">
                  <a href="${portCalmLink}" style="color: #3498db; word-break: break-all;">${portCalmLink}</a>
                </div>
              </div>
              
              <div class="info-item">
                <span class="info-label">Access Code:</span>
                <div>
                  <span class="access-code">${accessCode}</span>
                </div>
              </div>
              
              <div class="info-item">
                <span class="info-label">Link Expires:</span>
                <div class="info-value">
                  ${new Date(
                    Date.now() + 7 * 24 * 60 * 60 * 1000,
                  ).toLocaleDateString("en-US", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                  })}
                </div>
              </div>
            </div>
          </div>
          
          <div style="text-align: center;">
            <a href="${portCalmLink}" class="button">Access Your Contract Portal</a>
          </div>
          
          <div class="section">
            <div class="section-title">📝 Action Required</div>
            <div class="steps">
              <ol>
                <li>Review the attached contract PDF file</li>
                <li>Click the button above or use the PortCalm link</li>
                <li>Enter the access code when prompted</li>
                <li>Complete the required actions in the portal</li>
                <li>Submit any additional documents if required</li>
              </ol>
            </div>
          </div>
          
          ${
            additionalNotes
              ? `
          <div class="notes">
            <div class="notes-title">📌 Additional Notes</div>
            <p>${additionalNotes}</p>
          </div>
          `
              : ""
          }
          
          <p>If you encounter any issues or have questions regarding the contract, please contact HR or your manager.</p>
          
          <p style="margin-top: 30px;">
            Best regards,<br>
            <strong>HR Department</strong><br>
            Visa Processing Team
          </p>
        </div>
        
        <div class="footer">
          <p>This is an automated message. Please do not reply to this email.</p>
          <div class="company-info">
            <p>© ${new Date().getFullYear()} Your Company Name. All rights reserved.</p>
            <p>This email and any attachments are confidential and intended solely for the addressee.</p>
          </div>
        </div>
      </div>
    </body>
    </html>
  `;
}
