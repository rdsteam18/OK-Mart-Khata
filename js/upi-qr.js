// OK Mart UPI — dynamic QR helpers (shared by Khata pages).
// UPI ID verified 2026-11-27: the QR image Devdhar sent decodes to
// upi://pay?pa=8530986425@upi&pn=RAJPUT%20JULIBEN%20RAKSHSINGH
// A dynamic QR carries the amount in the UPI link itself, so scanning it
// opens the payer's UPI app with the exact amount already filled in.
// UPI account Devdhar ki mummy ka hai (Rajput Juliben Rakshsingh) —
// store OK Mart hai, paise unke account me jate hain. Isliye pn me
// unka naam aata hai, store ka nahi.
var OKMART_UPI_ID = '8530986425@upi';
var OKMART_UPI_NAME = 'Rajput Juliben Rakshsingh';
// Public pay page (GitHub Pages) — used in WhatsApp reminders. The page shows
// the amount QR + a tap-to-pay button, so the customer pays the exact due.
var OKMART_PAY_PAGE = 'https://rdsteam18.github.io/OK-Mart-Khata/pay-qr.html';

// upi://pay?pa=<vpa>&pn=<name>&am=<amount>&cu=INR[&tn=<note>]
// am is ALWAYS two-decimal ('20.00') — NPCI spec requires it, and BHIM +
// Jar reject the whole intent as 'Invalid UPI ID' on a bare integer
// (verified 2026-12-03: am=20 failed on BHIM/Jar, worked on PhonePe/
// Amazon Pay). Amount is rounded to whole rupees; am is omitted when
// amount is 0/unknown (plain static-style QR, no pre-filled amount).
function buildUpiPayLink(amount, note) {
    var am = Math.round(Number(amount) || 0);
    // NOTE: pa carries the VPA with a RAW '@' (no encodeURIComponent).
    // encodeURIComponent turns '@' into '%40' — FamPay decodes it, but
    // BHIM UPI shows it literally as '8530986425%40upi' and cannot pay.
    // NPCI's UPI deep-link spec uses pa=<vpa> with the '@' unencoded.
    var q = 'pa=' + OKMART_UPI_ID
        + '&pn=' + encodeURIComponent(OKMART_UPI_NAME)
        + '&cu=INR';
    if (am > 0) q += '&am=' + am.toFixed(2);
    if (note) q += '&tn=' + encodeURIComponent(note);
    return 'upi://pay?' + q;
}

// Render a dynamic-amount QR into el (clears it first). Needs QRCode.js
// (qrcodejs CDN). Returns true when a QR was drawn, false when the
// library is missing — callers fall back to the static QR image then.
function renderUpiQr(el, amount, note) {
    if (!el || typeof QRCode === 'undefined') return false;
    el.innerHTML = '';
    new QRCode(el, {
        text: buildUpiPayLink(amount, note),
        width: 180, height: 180,
        correctLevel: QRCode.CorrectLevel.M
    });
    // qrcodejs paints the QR on a <canvas> SYNCHRONOUSLY, but its <img>
    // copy is made ASYNC (a data-URI support test runs first) — and on
    // some phones that step never finishes, so the QR stayed blank both
    // on screen and in the PDF. Fix: copy the canvas into the <img>
    // ourselves, right now, so the image exists the instant this returns.
    // If the copy fails, leave the canvas visible — the QR must never
    // be blank.
    var c = el.querySelector('canvas');
    var img = el.querySelector('img');
    try {
        if (c && img) {
            img.src = c.toDataURL('image/png');
            img.style.display = 'block';
            c.style.display = 'none';
        }
    } catch (e) {
        if (c) c.style.display = '';
        if (img) img.style.display = 'none';
    }
    return true;
}

// Full pay-page URL for a given amount, for WhatsApp reminder messages.
function upiPayPageUrl(amount, note) {
    var url = OKMART_PAY_PAGE + '?am=' + Math.round(Number(amount) || 0);
    if (note) url += '&tn=' + encodeURIComponent(note);
    return url;
}
