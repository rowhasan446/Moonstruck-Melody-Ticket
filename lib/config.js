// Everything about the event lives here. Safe to import from the browser.
export const EVENT = {
  title: 'Moonstruck Melody',
  artist: 'Priyanka Gope',
  presenter: 'Guru Greeho',
  startsAt: '2027-01-03T18:00:00+06:00',
  dateLong: 'Sunday, 3 January 2027',
  dateShort: '3 January 2027',
  time: '6:00 PM',
  venue: 'Osman Jamal Auditorium',
  venueLine: 'Faculty of Fine Arts, University of Dhaka',
  // Google Maps > Share > Embed a map: the src address
  mapEmbed: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3652.3273622012853!2d90.39038377807425!3d23.735702934392084!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3755b9768a42fce3%3A0xf66a996f117f48a!2sFaculty%20of%20Fine%20Arts%2C%20University%20of%20Dhaka!5e0!3m2!1sen!2sbd!4v1798040329597!5m2!1sen!2sbd',
  mapsLink: 'https://www.google.com/maps/search/?api=1&query=Faculty+of+Fine+Arts%2C+University+of+Dhaka',
};
export const PRICE = { general: 1000, student: 500 };
export const BKASH = { number: '01627734707', display: '01627-734707', international: '+880 1627-734707' };
export const priceFor = (isStudent) => (isStudent ? PRICE.student : PRICE.general);
export const taka = (n) => `${Number(n).toLocaleString('en-US')} BDT`;
