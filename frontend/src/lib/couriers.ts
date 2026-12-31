/** Couriers the store may book itself, and the page where each shows a parcel. */
interface Courier {
  name: string;
  /** The tracking page; {number} is replaced. Without it the page asks the customer for the number. */
  page: string;
}

export const COURIERS: readonly Courier[] = [
  { name: "Delhivery", page: "https://www.delhivery.com/track-v2/package/{number}" },
  { name: "Xpressbees", page: "https://www.xpressbees.com/shipment/tracking?awbNo={number}" },
  { name: "Blue Dart", page: "https://www.bluedart.com/trackdartresultthirdparty?trackFor=0&trackNo={number}" },
  { name: "Ekart", page: "https://ekartlogistics.com/ekartlogistics-web/shipmenttrack/{number}" },
  { name: "Amazon Shipping", page: "https://track.amazon.in/tracking/{number}" },
  { name: "DTDC", page: "https://www.dtdc.com/track-your-shipment/" },
  { name: "Shadowfax", page: "https://www.shadowfax.in/track-order" },
  { name: "India Post", page: "https://www.indiapost.gov.in/" },
  { name: "Trackon", page: "https://trackon.in/" },
  { name: "Shree Maruti", page: "https://www.shreemaruti.com/track-shipment/" },
];

export const OTHER_COURIER = "Another courier";

export function getTrackingPage(courier: string, number: string): string {
  const page = COURIERS.find(({ name }) => name === courier)?.page ?? "";
  if (!page.includes("{number}")) return page;
  return number.trim() ? page.replace("{number}", encodeURIComponent(number.trim())) : "";
}
