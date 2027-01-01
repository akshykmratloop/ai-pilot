export interface ShellStrings {
  appName: string;
  appDescription: string;
  homeLink: (appName: string) => string;
  themeSystem: string;
  themeLight: string;
  themeDark: string;
  themeLabel: (current: string, next: string) => string;
  errorEyebrow: string;
  errorTitle: string;
  errorText: string;
  errorRetry: string;
  errorPickNew: string;
  errorReference: (digest: string) => string;
  notFoundMetaTitle: string;
  notFoundEyebrow: string;
  notFoundTitle: string;
  notFoundText: string;
  notFoundCta: string;
}
