const {onCall, onRequest} = require('firebase-functions/v2/https');
const {onSchedule} = require('firebase-functions/v2/scheduler');
const {defineSecret} = require('firebase-functions/params');
const admin = require('firebase-admin');
const crypto = require('crypto');

admin.initializeApp();
const db = admin.firestore();
const REGION = 'asia-south1';
const RAZORPAY_KEY_ID = defineSecret('RAZORPAY_KEY_ID');
const RAZORPAY_KEY_SECRET = defineSecret('RAZORPAY_KEY_SECRET');
const RAZORPAY_WEBHOOK_SECRET = defineSecret('RAZORPAY_WEBHOOK_SECRET');
const WA_TOKEN = defineSecret('WA_TOKEN');
const WA_PHONE_NUMBER_ID = defineSecret('WA_PHONE_NUMBER_ID');
const WA_GRAPH_VERSION = 'v24.0';

async function isAdmin(context) {
  return !!context.auth && (context.auth.token.email || '').toLowerCase() === 'garvitmodak913@gmail.com';
}

async function getPlans() {
  const s = await db.collection('settings').doc('billing').get();
  const d = s.exists ? s.data() : {};
  return Array.isArray(d.plans) && d.plans.length ? d.plans : [['Monthly',1,499],['6 Months',6,2499],['Yearly',12,4999]];
}

exports.ensureGymTrial = onCall({region: REGION}, async (request) => {
  if (!request.auth) throw new Error('Login required');
  const gymRef = db.collection('gyms').doc(request.auth.uid);
  const planRef = gymRef.collection('billing').doc('plan');
  const days = Math.max(1, Math.min(30, Number(request.data?.trialDays || 7)));
  const existing = await planRef.get();
  if (existing.exists) return {created:false};
  const until = new Date(Date.now() + days * 86400000);
  await db.runTransaction(async tx => {
    const again = await tx.get(planRef);
    if (again.exists) return;
    tx.set(planRef, {plan:'Demo Trial', amount:0, paidUntil:admin.firestore.Timestamp.fromDate(until), status:'trial', trial:true, trialDays:days, startedAt:admin.firestore.FieldValue.serverTimestamp()});
    tx.set(gymRef, {subscriptionStatus:'trial', trialEndsAt:admin.firestore.Timestamp.fromDate(until), email:request.auth.token.email || ''}, {merge:true});
  });
  return {created:true, paidUntil:until.toISOString()};
});

exports.createRazorpayOrder = onCall({region: REGION, secrets: [RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET]}, async (request) => {
  if (!request.auth) throw new Error('Login required');
  const planName = String(request.data?.planName || '');
  const plans = await getPlans();
  const p = plans.find(x => String(x[0]) === planName);
  if (!p) throw new Error('Invalid plan');
  const amount = Math.max(1, Math.round(Number(p[2]) * 100));
  const auth = Buffer.from(`${RAZORPAY_KEY_ID.value()}:${RAZORPAY_KEY_SECRET.value()}`).toString('base64');
  const body = JSON.stringify({amount, currency:'INR', receipt:`fd_${request.auth.uid}_${Date.now()}`, notes:{gymUid:request.auth.uid, planName:String(p[0]), months:Number(p[1])}});
  const r = await fetch('https://api.razorpay.com/v1/orders', {method:'POST', headers:{Authorization:`Basic ${auth}`,'Content-Type':'application/json'}, body});
  if (!r.ok) throw new Error(`Razorpay order failed: ${r.status}`);
  const o = await r.json();
  return {orderId:o.id, amount:o.amount, keyId:RAZORPAY_KEY_ID.value()};
});

exports.razorpayWebhook = onRequest({region: REGION, secrets:[RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET]}, async (req,res) => {
  const sig = req.get('x-razorpay-signature') || '';
  const raw = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
  const expected = crypto.createHmac('sha256', RAZORPAY_WEBHOOK_SECRET.value()).update(raw).digest('hex');
  if (!sig || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return res.status(401).send('bad signature');
  const eventId = req.get('x-razorpay-event-id') || crypto.createHash('sha256').update(raw).digest('hex');
  const eventRef = db.collection('billingEvents').doc(eventId);
  if ((await eventRef.get()).exists) return res.status(200).send('ok');
  await eventRef.set({receivedAt:admin.firestore.FieldValue.serverTimestamp(),type:req.body?.event || ''});

  const payment = req.body?.payload?.payment?.entity;
  const order = req.body?.payload?.order?.entity;
  if (!payment || !order || !['payment.captured','order.paid'].includes(req.body?.event)) return res.status(200).send('ignored');
  const gymUid = String(order.notes?.gymUid || '');
  const planName = String(order.notes?.planName || '');
  const months = Number(order.notes?.months || 0);
  if (!gymUid || !planName || !months) return res.status(200).send('missing notes');

  const planRef = db.collection('gyms').doc(gymUid).collection('billing').doc('plan');
  await db.runTransaction(async tx => {
    const snap = await tx.get(planRef);
    const old = snap.exists ? snap.data() : {};
    const oldUntil = old.paidUntil?.toMillis ? old.paidUntil.toMillis() : Number(old.paidUntil || 0);
    const start = Math.max(Date.now(), oldUntil);
    const until = new Date(start);
    until.setMonth(until.getMonth() + months);
    tx.set(planRef,{plan:planName,amount:Number(payment.amount||0)/100,paidUntil:admin.firestore.Timestamp.fromDate(until),status:'active',paymentId:payment.id,orderId:order.id,updatedAt:admin.firestore.FieldValue.serverTimestamp(),autoActivated:true},{merge:true});
    tx.set(db.collection('gyms').doc(gymUid),{lastPaymentAt:admin.firestore.FieldValue.serverTimestamp(),subscriptionStatus:'active'},{merge:true});
  });
  return res.status(200).send('activated');
});

async function sendWhatsApp(to,text) {
  const token = WA_TOKEN.value(); const phoneId = WA_PHONE_NUMBER_ID.value();
  if (!token || !phoneId || !to) return false;
  const r = await fetch(`https://graph.facebook.com/${WA_GRAPH_VERSION}/${phoneId}/messages`, {method:'POST', headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'}, body:JSON.stringify({messaging_product:'whatsapp',to:String(to).replace(/\D/g,''),type:'text',text:{body:text}})});
  return r.ok;
}

exports.dailyGymSubscriptionReminders = onSchedule({region:REGION, schedule:'every day 09:00', timeZone:'Asia/Kolkata', secrets:[WA_TOKEN,WA_PHONE_NUMBER_ID]}, async () => {
  const snap = await db.collection('gyms').get();
  const now = Date.now();
  for (const doc of snap.docs) {
    const d = doc.data() || {};
    const b = await doc.ref.collection('billing').doc('plan').get();
    if (!b.exists) continue;
    const x=b.data()||{}; const until=x.paidUntil?.toMillis ? x.paidUntil.toMillis() : Number(x.paidUntil||0); if (!until) continue;
    const days=Math.ceil((until-now)/86400000); const phone=d.phone||d.ownerPhone||''; if(!phone) continue;
    let text='';
    if(days===7) text=`FitDesk reminder: your subscription expires in 7 days. Please renew to keep your gym active.`;
    else if(days===3) text=`FitDesk reminder: your subscription expires in 3 days.`;
    else if(days===1) text=`FitDesk reminder: your subscription expires tomorrow.`;
    else if(days<=0) text=`FitDesk: your subscription has expired. The app is locked until renewal.`;
    if(text) await sendWhatsApp(phone,text).catch(()=>{});
  }
});
