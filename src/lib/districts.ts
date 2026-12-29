export interface DistrictOption {
  name: string;
  division: string;
}

/**
 * Fixed list of all 64 districts of Bangladesh, ordered alphabetically
 * within each administrative division. Used for player home districts and
 * district leaderboards (never inferred from IP location).
 */
export const BANGLADESH_DISTRICTS: DistrictOption[] = [
  // Khulna Division (Primary launch corridor highlighted first)
  { name: 'Kushtia', division: 'Khulna' },
  { name: 'Meherpur', division: 'Khulna' },
  { name: 'Chuadanga', division: 'Khulna' },
  { name: 'Jhenaidah', division: 'Khulna' },
  { name: 'Bagerhat', division: 'Khulna' },
  { name: 'Jashore', division: 'Khulna' },
  { name: 'Khulna', division: 'Khulna' },
  { name: 'Magura', division: 'Khulna' },
  { name: 'Narail', division: 'Khulna' },
  { name: 'Satkhira', division: 'Khulna' },

  // Dhaka Division
  { name: 'Dhaka', division: 'Dhaka' },
  { name: 'Faridpur', division: 'Dhaka' },
  { name: 'Gazipur', division: 'Dhaka' },
  { name: 'Gopalganj', division: 'Dhaka' },
  { name: 'Kishoreganj', division: 'Dhaka' },
  { name: 'Madaripur', division: 'Dhaka' },
  { name: 'Manikganj', division: 'Dhaka' },
  { name: 'Munshiganj', division: 'Dhaka' },
  { name: 'Narayanganj', division: 'Dhaka' },
  { name: 'Narsingdi', division: 'Dhaka' },
  { name: 'Rajbari', division: 'Dhaka' },
  { name: 'Shariatpur', division: 'Dhaka' },
  { name: 'Tangail', division: 'Dhaka' },

  // Rajshahi Division
  { name: 'Bogura', division: 'Rajshahi' },
  { name: 'Chapainawabganj', division: 'Rajshahi' },
  { name: 'Joypurhat', division: 'Rajshahi' },
  { name: 'Naogaon', division: 'Rajshahi' },
  { name: 'Natore', division: 'Rajshahi' },
  { name: 'Pabna', division: 'Rajshahi' },
  { name: 'Rajshahi', division: 'Rajshahi' },
  { name: 'Sirajganj', division: 'Rajshahi' },

  // Chattogram Division
  { name: 'Bandarban', division: 'Chattogram' },
  { name: 'Brahmanbaria', division: 'Chattogram' },
  { name: 'Chandpur', division: 'Chattogram' },
  { name: 'Chattogram', division: 'Chattogram' },
  { name: "Cox's Bazar", division: 'Chattogram' },
  { name: 'Cumilla', division: 'Chattogram' },
  { name: 'Feni', division: 'Chattogram' },
  { name: 'Khagrachhari', division: 'Chattogram' },
  { name: 'Lakshmipur', division: 'Chattogram' },
  { name: 'Noakhali', division: 'Chattogram' },
  { name: 'Rangamati', division: 'Chattogram' },

  // Sylhet Division
  { name: 'Habiganj', division: 'Sylhet' },
  { name: 'Moulvibazar', division: 'Sylhet' },
  { name: 'Sunamganj', division: 'Sylhet' },
  { name: 'Sylhet', division: 'Sylhet' },

  // Barishal Division
  { name: 'Barguna', division: 'Barishal' },
  { name: 'Barishal', division: 'Barishal' },
  { name: 'Bhola', division: 'Barishal' },
  { name: 'Jhalokati', division: 'Barishal' },
  { name: 'Patuakhali', division: 'Barishal' },
  { name: 'Pirojpur', division: 'Barishal' },

  // Rangpur Division
  { name: 'Dinajpur', division: 'Rangpur' },
  { name: 'Gaibandha', division: 'Rangpur' },
  { name: 'Kurigram', division: 'Rangpur' },
  { name: 'Lalmonirhat', division: 'Rangpur' },
  { name: 'Nilphamari', division: 'Rangpur' },
  { name: 'Panchagarh', division: 'Rangpur' },
  { name: 'Rangpur', division: 'Rangpur' },
  { name: 'Thakurgaon', division: 'Rangpur' },

  // Mymensingh Division
  { name: 'Jamalpur', division: 'Mymensingh' },
  { name: 'Mymensingh', division: 'Mymensingh' },
  { name: 'Netrokona', division: 'Mymensingh' },
  { name: 'Sherpur', division: 'Mymensingh' },
];

export const DISTRICT_NAMES = BANGLADESH_DISTRICTS.map((d) => d.name);

export const DISTRICT_SET = new Set<string>(DISTRICT_NAMES);

export const DIVISIONS = Array.from(
  new Set(BANGLADESH_DISTRICTS.map((d) => d.division)),
);

export const DISTRICT_CHANGE_COOLDOWN_DAYS = 30;
export const DISTRICT_CHANGE_COOLDOWN_MS =
  DISTRICT_CHANGE_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

export function isValidDistrict(name: string): boolean {
  return DISTRICT_SET.has(name);
}
