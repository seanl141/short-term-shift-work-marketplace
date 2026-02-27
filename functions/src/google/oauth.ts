import { google } from "googleapis";

const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI
);

export const getAuthUrl = (state: string) => {
  return oauth2Client.generateAuthUrl({
    access_type: "offline", // required for refresh token
    prompt: "consent",      // forces refresh token every time
    state,
    scope: [
      "https://www.googleapis.com/auth/calendar.events"
    ],
  });
};

export const exchangeCodeForTokens = async (code: string) => {
  const { tokens } = await oauth2Client.getToken(code);
  return tokens;
};

export { oauth2Client };