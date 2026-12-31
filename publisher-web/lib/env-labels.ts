import { fieldLabelForEnv } from './credential-fields';

const SUFFIXES: Array<[RegExp, string]> = [
  [/_CONNECTED_ACCOUNT_ID$/, ' connected account'],
  [/_ACCESS_TOKEN$/, ' access token'],
  [/_API_TOKEN$/, ' API token'],
  [/_API_KEY$/, ' API key'],
  [/_BASE_URL$/, ' API base URL'],
  [/_USER_ID$/, ' user id'],
  [/_AUTHOR_URN$/, ' author URN'],
  [/_AUTHOR_ID$/, ' author id'],
  [/_WORKSPACE_ID$/, ' workspace id'],
  [/_SOCIAL_SET_ID$/, ' social set id'],
  [/_BLOG_ID$/, ' brand / blog id'],
  [/_TOKEN$/, ' token'],
];

function titleCaseWords(value: string): string {
  return value
    .split('_')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

export function envVarHumanLabel(envKey: string): string {
  const known = fieldLabelForEnv(envKey);
  if (known) return known;
  for (const [pattern, label] of SUFFIXES) {
    if (pattern.test(envKey)) {
      const brand = titleCaseWords(envKey.replace(pattern, ''));
      return (brand + label).trim();
    }
  }
  return titleCaseWords(envKey);
}
