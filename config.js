// ===== PSA APP SETTINGS =====
// The only file you may need to edit by hand. Everything else is managed from the admin page.
window.PSA = {
  // Paste your Google Apps Script web app link between the quotes (SETUP GUIDE, part A, step 8).
  apiUrl: 'https://script.google.com/macros/s/AKfycbzXThgJl0GxnNAKeFbkTO6GvRxQCB7TcORgT-lMCSfYGZEFPDdkDUVxXTHOCaCDME73/exec',

  contacts: {
    ceo: { name: 'Perpetual Success', role: 'CEO', phone: '09013894715' },
    manager: { name: 'Mr. Favour', role: 'Manager', phone: '07062581494' },
    dsa: { name: 'Miss Dumsie', role: 'Director of Students\' Affairs', phone: '08168855056' }
  },

  bank: {
    name: 'Oluwadumininu Adeneye',
    number: '1040666998',
    bank: 'GTBank (Guaranty Trust Bank)'
  },

  youtube: 'https://www.youtube.com/@PerpetualSuccessAcademy',

  // Used only until the app reaches the PSA sheet. The admin page changes the real ones.
  defaults: {
    utmeStart: '2027-03-15', utmeEnd: '2027-03-25', jambMock: '2027-02-20',
    prices: { APP: 2000, APP_PREMIUM: 2000, CLASS: 6000, CLASS2: 11000, CLASS3: 16000, CLASS_APP: 8000, NOTE: 2000 }
  }
};
