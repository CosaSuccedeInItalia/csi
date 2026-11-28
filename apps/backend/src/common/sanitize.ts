const CONNECTION_STRING = /postgres(?:ql)?:\/\/[^\s'"]+/gi;

export function sanitize(value: string): string {
  return value.replace(CONNECTION_STRING, 'postgresql://***');
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return sanitize(error.message);
  }
  return 'Unknown error';
}
