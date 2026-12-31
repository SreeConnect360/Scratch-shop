/// The same lists as on the website (`frontend/src/lib/places.ts`).
const List<String> indianStates = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', //
  'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', //
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', //
  'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', //
  'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh', //
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry', //
];

const List<String> countries = [
  'Afghanistan', 'Albania', 'Algeria', 'Andorra', 'Angola', 'Antigua and Barbuda', 'Argentina', 'Armenia', 'Australia', //
  'Austria', 'Azerbaijan', 'Bahamas', 'Bahrain', 'Bangladesh', 'Barbados', 'Belarus', 'Belgium', 'Belize', //
  'Benin', 'Bhutan', 'Bolivia', 'Bosnia and Herzegovina', 'Botswana', 'Brazil', 'Brunei', 'Bulgaria', 'Burkina Faso', //
  'Burundi', 'Cambodia', 'Cameroon', 'Canada', 'Cape Verde', 'Central African Republic', 'Chad', 'Chile', 'China', //
  'Colombia', 'Comoros', 'Congo', 'Costa Rica', 'Croatia', 'Cuba', 'Cyprus', 'Czech Republic', 'Denmark', //
  'Djibouti', 'Dominica', 'Dominican Republic', 'Ecuador', 'Egypt', 'El Salvador', 'Equatorial Guinea', 'Eritrea', 'Estonia', //
  'Eswatini', 'Ethiopia', 'Fiji', 'Finland', 'France', 'Gabon', 'Gambia', 'Georgia', 'Germany', //
  'Ghana', 'Greece', 'Grenada', 'Guatemala', 'Guinea', 'Guinea-Bissau', 'Guyana', 'Haiti', 'Honduras', //
  'Hungary', 'Iceland', 'India', 'Indonesia', 'Iran', 'Iraq', 'Ireland', 'Israel', 'Italy', //
  'Ivory Coast', 'Jamaica', 'Japan', 'Jordan', 'Kazakhstan', 'Kenya', 'Kiribati', 'Kuwait', 'Kyrgyzstan', //
  'Laos', 'Latvia', 'Lebanon', 'Lesotho', 'Liberia', 'Libya', 'Liechtenstein', 'Lithuania', 'Luxembourg', //
  'Madagascar', 'Malawi', 'Malaysia', 'Maldives', 'Mali', 'Malta', 'Marshall Islands', 'Mauritania', 'Mauritius', //
  'Mexico', 'Micronesia', 'Moldova', 'Monaco', 'Mongolia', 'Montenegro', 'Morocco', 'Mozambique', 'Myanmar', //
  'Namibia', 'Nauru', 'Nepal', 'Netherlands', 'New Zealand', 'Nicaragua', 'Niger', 'Nigeria', 'North Korea', //
  'North Macedonia', 'Norway', 'Oman', 'Pakistan', 'Palau', 'Palestine', 'Panama', 'Papua New Guinea', 'Paraguay', //
  'Peru', 'Philippines', 'Poland', 'Portugal', 'Qatar', 'Romania', 'Russia', 'Rwanda', 'Saint Kitts and Nevis', //
  'Saint Lucia', 'Saint Vincent and the Grenadines', 'Samoa', 'San Marino', 'Sao Tome and Principe', 'Saudi Arabia', 'Senegal', 'Serbia', 'Seychelles', //
  'Sierra Leone', 'Singapore', 'Slovakia', 'Slovenia', 'Solomon Islands', 'Somalia', 'South Africa', 'South Korea', 'South Sudan', //
  'Spain', 'Sri Lanka', 'Sudan', 'Suriname', 'Sweden', 'Switzerland', 'Syria', 'Taiwan', 'Tajikistan', //
  'Tanzania', 'Thailand', 'Timor-Leste', 'Togo', 'Tonga', 'Trinidad and Tobago', 'Tunisia', 'Turkey', 'Turkmenistan', //
  'Tuvalu', 'Uganda', 'Ukraine', 'United Arab Emirates', 'United Kingdom', 'United States', 'Uruguay', 'Uzbekistan', 'Vanuatu', //
  'Vatican City', 'Venezuela', 'Vietnam', 'Yemen', 'Zambia', 'Zimbabwe', //
];

class DialingCode {
  const DialingCode(this.country, this.code, this.digits);

  final String country;
  final String code;
  final int digits;
}

const List<DialingCode> dialingCodes = [
  DialingCode('India', '+91', 10),
  DialingCode('United States', '+1', 10),
  DialingCode('United Kingdom', '+44', 10),
  DialingCode('Canada', '+1', 10),
  DialingCode('Australia', '+61', 9),
  DialingCode('United Arab Emirates', '+971', 9),
  DialingCode('Singapore', '+65', 8),
  DialingCode('Germany', '+49', 10),
  DialingCode('France', '+33', 9),
  DialingCode('Italy', '+39', 10),
  DialingCode('Japan', '+81', 10),
  DialingCode('China', '+86', 11),
  DialingCode('Saudi Arabia', '+966', 9),
  DialingCode('Brazil', '+55', 11),
  DialingCode('South Korea', '+82', 10),
  DialingCode('Spain', '+34', 9),
  DialingCode('Netherlands', '+31', 9),
  DialingCode('Switzerland', '+41', 9),
  DialingCode('Sweden', '+46', 9),
  DialingCode('Mexico', '+52', 10),
  DialingCode('Russia', '+7', 10),
  DialingCode('Turkey', '+90', 10),
  DialingCode('Indonesia', '+62', 11),
  DialingCode('Malaysia', '+60', 9),
  DialingCode('Thailand', '+66', 9),
  DialingCode('Vietnam', '+84', 9),
  DialingCode('Philippines', '+63', 10),
  DialingCode('South Africa', '+27', 9),
  DialingCode('Nigeria', '+234', 10),
  DialingCode('Kenya', '+254', 9),
];

const String _homeCode = '+91';
const int _homeDigits = 10;
final RegExp _notDigit = RegExp(r'\D');

/// Splits a saved phone number into its dialing code and local digits, whatever format it was saved in.
({String code, String number}) splitPhone(String saved) {
  final raw = saved.trim();
  // Longest code first, so +971 is never read as a shorter code that starts the same way.
  final known = [...dialingCodes]..sort((a, b) => b.code.length.compareTo(a.code.length));
  final match = known.where((entry) => raw.startsWith(entry.code)).firstOrNull;
  if (match != null) return (code: match.code, number: raw.substring(match.code.length).replaceAll(_notDigit, ''));
  final digits = raw.replaceAll(_notDigit, '').replaceFirst(RegExp('^0+'), '');
  final hasPrefix = digits.length == _homeDigits + 2 && digits.startsWith('91');
  return (code: _homeCode, number: hasPrefix ? digits.substring(2) : digits);
}

/// How many digits a number in this country has.
int digitsOf(String code) => dialingCodes.where((entry) => entry.code == code).firstOrNull?.digits ?? _homeDigits;
