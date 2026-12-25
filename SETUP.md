# FitDesk v7 setup

## GitHub
Upload the contents of this folder to the repository root (not the parent folder itself).

## FitDesk subscription admin
The developer account configured in `config.js` gets an **Admin** button after Google login.
From Admin you can change FitDesk subscription plan names, months, prices and the payment UPI without editing files.

The gym's own membership fees remain separate in Members/Plans/Money.

## Activation
The free build uses UPI + manual verification. After confirming a payment, the developer/admin can enter the gym Firebase UID and activate/extend the selected plan.

True automatic payment-to-activation needs a payment gateway webhook and a secure backend. Do not put gateway secret keys in this frontend.
