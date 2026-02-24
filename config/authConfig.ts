import { Configuration, LogLevel } from '@azure/msal-browser';

// Azure AD credentials from environment variables
const AZURE_CLIENT_ID = process.env.NEXT_PUBLIC_AZURE_CLIENT_ID || '';
const AZURE_TENANT_ID = process.env.NEXT_PUBLIC_AZURE_TENANT_ID || '';
const REDIRECT_URI =
  process.env.NEXT_PUBLIC_REDIRECT_URI ||
  (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000');

// Domain restriction — only Thakral group email accounts allowed
export const ALLOWED_DOMAINS = [
  '@thakralone.com',
  '@thakralone.in',
  '@trident.lk',
  '@thakralvn.com',
  '@thakral.com',
];

// Display string for UI
export const ALLOWED_DOMAIN = '@thakralone.com, @thakralone.in, @trident.lk, @thakralvn.com, or @thakral.com';

export const isAllowedDomain = (email: string): boolean => {
  const lowerEmail = email.toLowerCase();
  return ALLOWED_DOMAINS.some((domain) => lowerEmail.endsWith(domain.toLowerCase()));
};

// Detect whether Azure AD is actually configured
export const isAzureADConfigured = (): boolean => {
  return !!(
    AZURE_CLIENT_ID &&
    AZURE_TENANT_ID &&
    AZURE_CLIENT_ID !== 'your-client-id' &&
    AZURE_TENANT_ID !== 'your-tenant-id' &&
    AZURE_CLIENT_ID.length > 10
  );
};

// MSAL configuration
export const msalConfig: Configuration = {
  auth: {
    clientId: AZURE_CLIENT_ID,
    authority: `https://login.microsoftonline.com/${AZURE_TENANT_ID}`,
    redirectUri: REDIRECT_URI,
    postLogoutRedirectUri: typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000',
  },
  cache: {
    cacheLocation: 'sessionStorage',
  },
  system: {
    loggerOptions: {
      loggerCallback: (level, message, containsPii) => {
        if (containsPii) return;
        if (level === LogLevel.Error) console.error(message);
        if (level === LogLevel.Warning) console.warn(message);
      },
      logLevel: LogLevel.Warning,
    },
  },
};

// OAuth scopes requested
export const loginRequest = {
  scopes: ['User.Read', 'openid', 'profile', 'email'],
};

// Primary admin email
export const PRIMARY_ADMIN_EMAIL = 'hussein.srour@thakralone.com';
