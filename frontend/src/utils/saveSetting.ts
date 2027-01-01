/** One of the table's settings, saved for everyone (POST /api/settings). */
export const saveSetting = (token: string, key: string, value: string | number) => fetch('/api/settings', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  body: JSON.stringify({ key, value }),
});
