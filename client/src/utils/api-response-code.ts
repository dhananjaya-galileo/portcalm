// Helper function to map status codes to messages (for common codes)
export function getStatusMessage(statusCode: number): string {
  const statusMessages: { [key: number]: string } = {
    400: "Bad Request",
    401: "Unauthorized",
    403: "Forbidden",
    404: "Not Found",
    413: "Payload Too Large",
    500: "Internal Server Error",
    502: "Bad Gateway",
    503: "Service Unavailable",
    504: "Gateway Timeout",
  };

  return statusMessages[statusCode] || `Unknown error (${statusCode})`;
}
