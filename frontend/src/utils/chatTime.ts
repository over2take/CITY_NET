/** A chat message's time as this computer's own clock has it, the server sending when it was sent (backend/chatTime.js); anything else as it is. */
export const chatTime = (sent: string): string => {
  const at = new Date(sent);
  return Number.isNaN(at.getTime()) ? sent : at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};
