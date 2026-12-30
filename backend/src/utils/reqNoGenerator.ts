export function generateRLNo(): string {

    const now = new Date();

    const year = now.getFullYear().toString().slice(-2);
    const month = String(now.getMonth() + 1).padStart(2, "0");

    const random = Math.random().toString(36).substring(2, 6).toUpperCase();

    return `RL${year}${month}${random}`;  // 10 chars
}