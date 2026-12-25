// FitDesk fallback settings. Normal pricing can be changed from the in-app Admin panel.
window.FD_CONFIG = {
  // Fallback UPI used until an Admin saves the live billing settings.
  upi: '',
  // Fallback plans; Admin can change these inside FitDesk.
  plans: [
    ['Monthly', 1, 499],
    ['6 Months', 6, 2499],
    ['Yearly', 12, 4999]
  ],
  // Only this Gmail gets the in-app FitDesk Admin panel.
  devEmail: 'garvitmodak913@gmail.com'
};
