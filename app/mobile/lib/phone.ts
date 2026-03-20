export interface PhoneCountryOption {
  code: "IE" | "GB" | "US";
  flag: string;
  name: string;
  dialCode: string;
  placeholder: string;
  validationPattern: RegExp;
  validationMessage: string;
  stripLeadingZero?: boolean;
}

export const PHONE_COUNTRY_OPTIONS: PhoneCountryOption[] = [
  {
    code: "IE",
    flag: "🇮🇪",
    name: "Ireland",
    dialCode: "+353",
    placeholder: "87 123 4567",
    validationPattern: /^(?:0?(?:8\d{8}|[1-9]\d{6,9}))$/,
    validationMessage: "Enter a valid Irish phone number.",
    stripLeadingZero: true,
  },
  {
    code: "GB",
    flag: "🇬🇧",
    name: "United Kingdom",
    dialCode: "+44",
    placeholder: "7123 456789",
    validationPattern: /^(?:0?(?:7\d{9}|[1-9]\d{8,9}))$/,
    validationMessage: "Enter a valid UK phone number.",
    stripLeadingZero: true,
  },
  {
    code: "US",
    flag: "🇺🇸",
    name: "United States",
    dialCode: "+1",
    placeholder: "201 555 0123",
    validationPattern: /^(?:[2-9]\d{2}[2-9]\d{6})$/,
    validationMessage: "Enter a valid 10-digit US phone number.",
  },
];

export const DEFAULT_PHONE_COUNTRY = PHONE_COUNTRY_OPTIONS[0];

export const normalizePhoneDigits = (value: string) => value.replace(/\D/g, "");

export const isValidPhoneNumber = (
  country: PhoneCountryOption,
  phoneNumber: string,
) => country.validationPattern.test(normalizePhoneDigits(phoneNumber));

export const toStoredPhoneNumber = (
  country: PhoneCountryOption,
  phoneNumber: string,
) => {
  let digits = normalizePhoneDigits(phoneNumber);

  if (country.stripLeadingZero && digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  return `${country.dialCode}${digits}`;
};
