// sms.js - reads Sri Lankan bank SMS alerts (HNB, ComBank, CDB, generic credits).
// Written by hand after three local-AI attempts failed the tests (see ai_log/).
const SMS = {
  MONTHS: { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 },

  ymd(y, m, d) {
    const yy = Number(y) < 100 ? 2000 + Number(y) : Number(y);
    return yy + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  },

  num(s) {
    return Math.round(parseFloat(String(s).replace(/,/g, "")) * 100) / 100;
  },

  clean(s) {
    return String(s).replace(/\s+/g, " ").trim().replace(/[\s,]+$/, "").replace(/\s+LKA?$/i, "").trim();
  },

  parse(text) {
    if (!text) return null;
    const t = String(text).replace(/\s+/g, " ").trim();
    if (/declin|reversed|failed|verification code|\bOTP (?:is|code)\b|one.time password/i.test(t)) return null;
    if (/payment made|towards settlement|payment received|thank you for your payment/i.test(t)) return null;
    let m;

    // HNB: "...PURCHASE, Debit account:...,Location:X, LK,Amount(Approx.):2700.00 LKR,...,Date:25.11.26,..."
    if (/HNB/i.test(t) && /Location:/i.test(t)) {
      const loc = t.match(/Location:\s*(.+?)\s*,\s*LK\s*,/i) || t.match(/Location:\s*(.+?)\s*,/i);
      const amt = t.match(/Amount(?:\(Approx\.?\))?\s*:\s*([\d,]+(?:\.\d+)?)\s*([A-Z]{3})/i);
      const dt = t.match(/Date:\s*(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2,4})/i);
      if (loc && amt && dt) {
        const credit = /CREDIT|DEPOSIT|RECEIVED/i.test(t.split("Location:")[0]) && !/PURCHASE|Debit/i.test(t);
        return { type: credit ? "income" : "expense", amount: this.num(amt[1]), currency: amt[2].toUpperCase(),
                 merchant: this.clean(loc[1]), date: this.ymd(dt[3], dt[2], dt[1]), bank: "HNB" };
      }
    }

    // ComBank: "Purchase at X LK for LKR 1,172.00 on 21/11/26 ... authorised"
    m = t.match(/Purchase at (.+?) for ([A-Z]{3}) ([\d,]+(?:\.\d+)?) on (\d{1,2})\/(\d{1,2})\/(\d{2,4})/i);
    if (m && /authori[sz]ed/i.test(t)) {
      return { type: "expense", amount: this.num(m[3]), currency: m[2].toUpperCase(), merchant: this.clean(m[1]),
               date: this.ymd(m[6], m[5], m[4]), bank: "ComBank" };
    }

    // CDB: "Txn for 1,900.00 on 17-NOV-26 06:54 PM at PLACE LKA~MERCHANT ~ is approved"
    m = t.match(/Txn for (?:([A-Z]{3}) )?([\d,]+(?:\.\d+)?) on (\d{1,2})-([A-Z]{3})-(\d{2,4}).*?~\s*(.*?)\s*~\s*is approved/i);
    if (m && this.MONTHS[m[4].toUpperCase()]) {
      return { type: "expense", amount: this.num(m[2]), currency: (m[1] || "LKR").toUpperCase(),
               merchant: this.clean(m[6]) || "Card purchase", date: this.ymd(m[5], this.MONTHS[m[4].toUpperCase()], m[3]),
               bank: "CDB" };
    }

    // Generic credit: "LKR 25,000.00 credited to your account ... on 26/11/26"
    m = t.match(/(LKR|Rs\.?)\s*([\d,]+(?:\.\d+)?)\s+(?:has been |was )?credited.*?(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/i);
    if (m) {
      return { type: "income", amount: this.num(m[2]), currency: "LKR", merchant: "Account credit",
               date: this.ymd(m[5], m[4], m[3]), bank: "" };
    }
    // Generic debit: "LKR 1,500.00 debited from your account ... on 26/11/26"
    // HNB account: "LKR 4,025.00 debited to Ac No:XXXX on 27/11/26 15:45:25 Reason:MB:Shop name Bal:LKR ..."
    m = t.match(/(LKR|Rs\.?)\s*([\d,]+(?:\.\d+)?)\s+(?:has been |was )?debited.*?(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/i);
    if (m) {
      let merchant = "Account debit";
      const why = t.match(/Reason:\s*(.+?)\s+Bal:/i);
      const at = t.match(/\bat\s+([A-Z0-9][^,.]{2,40})/i);
      if (why) {
        const r = why[1].replace(/^MB[:\s]+/i, "");
        const bill = r.match(/^BillPmt\/([^\/]+)/i);
        merchant = bill ? bill[1] + " bill" : r;
      } else if (at) merchant = at[1];
      return { type: "expense", amount: this.num(m[2]), currency: "LKR", merchant: this.clean(merchant),
               date: this.ymd(m[5], m[4], m[3]), bank: /Ac No/i.test(t) ? "HNB" : "" };
    }
    return null;
  },

  guessCategory(merchant, type) {
    if (type !== "expense") return "Other";
    const s = String(merchant || "");
    const rules = [
      ["Food", /cargills|keells|food ?city|super|hotel|restaurant|cafe|bakery|pizza|kfc/i],
      ["Transport", /uber|pickme|fuel|filling|petrol|lanka ioc|parking/i],
      ["Bills", /dialog|mobitel|hutch|\bslt\b|\bceb\b|water|google|netflix|apple\.com/i],
      ["Health", /medicare|pharmacy|hospital|clinic|medical|\blab\b/i],
      ["Noorya Gift stock", /gift|hand ?bag|wrap|packaging/i],
    ];
    for (const [cat, re] of rules) if (re.test(s)) return cat;
    return "Other";
  },

  ref(text) {
    let hash = 0;
    const s = String(text);
    for (let i = 0; i < s.length; i++) {
      hash = ((hash << 5) - hash) + s.charCodeAt(i);
      hash |= 0;
    }
    return "sms_" + Math.abs(hash).toString(16) + "_" + s.length;
  },
};
