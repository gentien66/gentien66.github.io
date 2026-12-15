/*!
 * ScopeLedger Engine v1.0
 * Fixed-price project economics: quote -> hours -> rate -> change orders -> cash.
 * Pure functions, no dependencies, no I/O. Runs in the browser and in any JS runtime.
 * Money is in major currency units (whatever currency you work in). No currency is assumed anywhere.
 * Every function takes one object and returns a new object. Nothing is mutated.
 * (c) 2026 ScopeLedger. Licensed for use inside the buyer's own business.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ScopeLedgerEngine = factory();
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var VERSION = '1.0.0';

  /* ---------- small numeric helpers ---------- */

  function num(v, fallback) {
    var n = typeof v === 'number' ? v : parseFloat(v);
    return isFinite(n) ? n : (fallback === undefined ? 0 : fallback);
  }

  function nonNeg(v, fallback) {
    var n = num(v, fallback === undefined ? 0 : fallback);
    return n < 0 ? 0 : n;
  }

  function pct(v) { // percentages are given as 0-100, stored as 0-1 internally
    var n = nonNeg(v);
    return n > 100 ? 100 : n;
  }

  function round(n, decimals) {
    var f = Math.pow(10, decimals === undefined ? 2 : decimals);
    return Math.round((n + Number.EPSILON) * f) / f;
  }

  function roundUpTo(n, step) {
    if (!(step > 0)) return round(n, 2);
    return round(Math.ceil(n / step - 1e-9) * step, 2);
  }

  function safeDiv(a, b, fallback) {
    return b === 0 ? (fallback === undefined ? 0 : fallback) : a / b;
  }

  /* ---------- 1. What a fixed price actually pays per hour ---------- */

  /**
   * quoteEconomics — the hours a fixed fee really consumes, and the rate it implies.
   *
   * fee                 fixed price you quoted, before tax
   * estHours            production hours you estimated for the agreed deliverables
   * adminPct            % of production hours spent on non-billable admin/PM/comms (10-30 is typical)
   * revRounds           revision rounds included in the price (each round is real work)
   * revHoursPerRound    hours one revision round consumes
   * contingencyPct      % buffer you added on top of the hours above (0 if you added none)
   * targetRate          the hourly rate you need to hit (used for gap reporting; 0 = skip)
   */
  function quoteEconomics(input) {
    var o = input || {};
    var fee = nonNeg(o.fee);
    var estHours = nonNeg(o.estHours);
    var adminPct = pct(o.adminPct);
    var revRounds = nonNeg(o.revRounds);
    var revHoursPerRound = nonNeg(o.revHoursPerRound);
    var contingencyPct = pct(o.contingencyPct);
    var targetRate = nonNeg(o.targetRate);

    var adminHours = estHours * adminPct / 100;
    var revisionHours = revRounds * revHoursPerRound;
    var baseHours = estHours + adminHours + revisionHours;
    var contingencyHours = baseHours * contingencyPct / 100;
    var totalHours = baseHours + contingencyHours;

    var effectiveRate = safeDiv(fee, totalHours, 0);
    var grossMarginPerHour = targetRate > 0 ? effectiveRate - targetRate : null;
    var rateGapPct = targetRate > 0 ? (effectiveRate / targetRate - 1) * 100 : null;

    return {
      fee: round(fee, 2),
      productionHours: round(estHours, 2),
      adminHours: round(adminHours, 2),
      revisionHours: round(revisionHours, 2),
      contingencyHours: round(contingencyHours, 2),
      totalHours: round(totalHours, 2),
      effectiveRate: round(effectiveRate, 2),
      targetRate: round(targetRate, 2),
      rateGap: grossMarginPerHour === null ? null : round(grossMarginPerHour, 2),
      rateGapPct: rateGapPct === null ? null : round(rateGapPct, 1),
      hoursArePaid: effectiveRate >= targetRate || targetRate === 0,
      // how much of the fee is 'overhead' that never shows on an invoice
      nonBillableSharePct: totalHours > 0 ? round((adminHours + revisionHours + contingencyHours) / totalHours * 100, 1) : 0
    };
  }

  /**
   * maxProductionHours — the most production hours this fee can afford at the target rate,
   * with admin, revisions and contingency still inside the price.
   * Solve fee / targetRate = (P * (1 + admin) + R) * (1 + contingency) for P.
   */
  function maxProductionHours(input) {
    var o = input || {};
    var fee = nonNeg(o.fee);
    var targetRate = nonNeg(o.targetRate);
    var adminPct = pct(o.adminPct);
    var revRounds = nonNeg(o.revRounds);
    var revHoursPerRound = nonNeg(o.revHoursPerRound);
    var contingencyPct = pct(o.contingencyPct);

    if (targetRate <= 0) return { affordableHours: 0, revisionHours: 0, adminHours: 0, contingencyHours: 0, totalHours: 0 };

    var totalHoursAllowed = fee / targetRate;
    var revisionHours = revRounds * revHoursPerRound;
    var hoursAfterContingency = totalHoursAllowed / (1 + contingencyPct / 100);
    var production = (hoursAfterContingency - revisionHours) / (1 + adminPct / 100);
    if (production < 0) production = 0;

    var adminHours = production * adminPct / 100;
    var contingencyHours = (production + adminHours + revisionHours) * contingencyPct / 100;

    return {
      affordableHours: round(production, 2),
      revisionHours: round(revisionHours, 2),
      adminHours: round(adminHours, 2),
      contingencyHours: round(contingencyHours, 2),
      totalHours: round(production + adminHours + revisionHours + contingencyHours, 2)
    };
  }

  /* ---------- 2. What extra work is worth ---------- */

  /**
   * changeOrderPrice — price a mid-project change request so the project stays on its rate.
   * hours              the extra hours the change really takes (not the hours the client guesses)
   * rate               the hourly rate the change is priced at (usually >= targetRate)
   * adminPct           admin/comms uplift for the change itself (default 15)
   * riskPct            unknown-unknowns uplift for changes (default 20)
   * rushPct            rush/weekend/out-of-sequence uplift
   * stakeholderPct     extra approvers / extra stakeholders uplift
   * minHours           minimum billable block (0.5h, 1h...); a 12-minute change is still a change
   * increment          round the price up to a clean number (25, 50, 100...)
   * feeFloor           never price a change below this (0 = no floor)
   */
  function changeOrderPrice(input) {
    var o = input || {};
    var hours = nonNeg(o.hours);
    var rate = nonNeg(o.rate);
    var adminPct = pct(o.adminPct === undefined ? 15 : o.adminPct);
    var riskPct = pct(o.riskPct === undefined ? 20 : o.riskPct);
    var rushPct = pct(o.rushPct);
    var stakeholderPct = pct(o.stakeholderPct);
    var minHours = nonNeg(o.minHours === undefined ? 0.5 : o.minHours);
    var increment = nonNeg(o.increment === undefined ? 25 : o.increment);
    var feeFloor = nonNeg(o.feeFloor);

    var billedHours = hours > 0 && hours < minHours ? minHours : hours;
    var multiplier = (1 + adminPct / 100) * (1 + riskPct / 100) * (1 + rushPct / 100) * (1 + stakeholderPct / 100);
    var raw = billedHours * rate * multiplier;
    if (raw < feeFloor) raw = feeFloor;
    var price = roundUpTo(raw, increment);

    return {
      requestedHours: round(hours, 2),
      billedHours: round(billedHours, 2),
      rate: round(rate, 2),
      multiplier: round(multiplier, 4),
      rawPrice: round(raw, 2),
      price: price,
      pricePerRequestedHour: hours > 0 ? round(price / hours, 2) : null,
      minimumApplied: hours > 0 && billedHours !== hours
    };
  }

  /**
   * unpaidScope — what informal "can you also..." requests have already cost you.
   * requests: [{ hours, label? }] — hours each absorbed request consumed (an estimate is fine)
   * rate:     the rate those hours should have earned (your target rate)
   * fee:      the project fee, to express the leak as a share of the price
   */
  function unpaidScope(input) {
    var o = input || {};
    var requests = Array.isArray(o.requests) ? o.requests : [];
    var rate = nonNeg(o.rate);
    var fee = nonNeg(o.fee);

    var hours = 0;
    var priced = requests.map(function (r, i) {
      var h = nonNeg(r && r.hours);
      hours += h;
      return { index: i, label: (r && r.label) || ('Request ' + (i + 1)), hours: round(h, 2), value: round(h * rate, 2) };
    });

    var value = round(hours * rate, 2);
    return {
      count: requests.length,
      hours: round(hours, 2),
      value: value,
      shareOfFeePct: fee > 0 ? round(value / fee * 100, 1) : null,
      requests: priced
    };
  }

  /* ---------- 3. Cash: payment terms and reserves ---------- */

  /**
   * paymentTermsCost — what waiting for the money costs, and what an early-payment discount costs.
   * fee            invoice amount
   * paymentDays    days from invoice to cash (your terms plus how late they actually pay)
   * annualRatePct  the rate you borrow at, or the return you give up (a credit line, a card, an overdraft)
   * earlyDiscountPct  discount % you offer for payment within earlyDays (0 = none)
   * earlyDays      how fast they must pay to earn the discount
   */
  function paymentTermsCost(input) {
    var o = input || {};
    var fee = nonNeg(o.fee);
    var days = nonNeg(o.paymentDays);
    var annual = nonNeg(o.annualRatePct);
    var earlyPct = pct(o.earlyDiscountPct);
    var earlyDays = nonNeg(o.earlyDays);

    var carryingCost = fee * (annual / 100) * (days / 365);
    var discountCost = fee * (earlyPct / 100);
    var savedDays = days > earlyDays ? days - earlyDays : 0;
    var discountSavesCarrying = fee * (annual / 100) * (savedDays / 365);

    return {
      fee: round(fee, 2),
      paymentDays: round(days, 1),
      carryingCost: round(carryingCost, 2),
      carryingCostPer30Days: round(fee * (annual / 100) * (30 / 365), 2),
      earlyDiscountCost: round(discountCost, 2),
      earlyDiscountSavesCarrying: round(discountSavesCarrying, 2),
      earlyDiscountNetCost: round(discountCost - discountSavesCarrying, 2),
      earlyDiscountWorthIt: earlyPct > 0 ? (discountCost <= discountSavesCarrying) : null
    };
  }

  /**
   * taxReserve — split an invoice into money you may spend and money that is not yours.
   * fee            invoice amount received (before or after tax — say which in your own books)
   * taxReservePct  share to set aside for income tax / VAT / social contributions
   * bufferFeePct   share to keep as a business buffer
   */
  function taxReserve(input) {
    var o = input || {};
    var fee = nonNeg(o.fee);
    var taxPct = pct(o.taxReservePct);
    var bufferPct = pct(o.bufferFeePct === undefined ? 0 : o.bufferFeePct);

    var tax = fee * taxPct / 100;
    var buffer = fee * bufferPct / 100;
    var spendable = fee - tax - buffer;
    return {
      received: round(fee, 2),
      reserve: round(tax, 2),
      buffer: round(buffer, 2),
      spendable: round(spendable, 2),
      spendablePerHour: null // filled by the caller when hours are known; kept explicit
    };
  }

  /* ---------- 4. The rate you actually need ---------- */

  /**
   * minimumRate — the hourly rate that pays for your life, your overhead and your non-billable time.
   * targetAnnualIncome  what you need to take out of the business per year, before personal tax
   * billableHoursPerWeek hours per week you can actually invoice (not hours worked)
   * weeksPerYear        weeks you work per year (47 is realistic after holidays and sick days)
   * overheadPct         business overhead as a % of income (software, insurance, accounting, kit)
   * utilizationPct      share of your working week that ends up billed (60-75 is normal)
   */
  function minimumRate(input) {
    var o = input || {};
    var income = nonNeg(o.targetAnnualIncome);
    var billablePerWeek = nonNeg(o.billableHoursPerWeek === undefined ? 25 : o.billableHoursPerWeek);
    var weeks = nonNeg(o.weeksPerYear === undefined ? 47 : o.weeksPerYear);
    var overheadPct = pct(o.overheadPct);
    var utilizationPct = pct(o.utilizationPct === undefined ? 65 : o.utilizationPct);

    var billableHours = billablePerWeek * (utilizationPct / 100) * weeks;
    var grossNeeded = income / (1 - overheadPct / 100);
    var rate = safeDiv(grossNeeded, billableHours, 0);

    return {
      billableHoursPerYear: round(billableHours, 1),
      grossRevenueNeeded: round(grossNeeded, 2),
      minimumRate: round(rate, 2),
      breakEvenHoursPerWeek: round(safeDiv(grossNeeded, rate, 0) / weeks, 1)
    };
  }

  /* ---------- 5. Auditing a quote before it is sent ---------- */

  /**
   * auditQuote — the checks a studio should run on every fixed price before it goes out.
   * Returns flags with a severity: 'red' (do not send), 'amber' (look again), 'info'.
   */
  function auditQuote(input) {
    var o = input || {};
    var econ = quoteEconomics(o);
    var flags = [];

    function flag(code, severity, message, value) {
      flags.push({ code: code, severity: severity, message: message, value: value === undefined ? null : value });
    }

    if (econ.fee <= 0) flag('no-fee', 'red', 'No price on the quote.', econ.fee);
    if (econ.totalHours <= 0 && econ.fee > 0) flag('no-hours', 'amber', 'Price entered without hours: the rate cannot be checked.', econ.totalHours);

    if (econ.targetRate > 0 && econ.effectiveRate > 0) {
      if (econ.effectiveRate < econ.targetRate * 0.85) {
        flag('rate-below-target', 'red',
          'At handover this price pays ' + econ.effectiveRate + ' per hour against a target of ' + econ.targetRate + '.',
          econ.rateGapPct);
      } else if (econ.effectiveRate < econ.targetRate) {
        flag('rate-slightly-below', 'amber',
          'This price pays ' + econ.effectiveRate + ' per hour: ' + Math.abs(econ.rateGapPct) + '% under target.',
          econ.rateGapPct);
      } else {
        flag('rate-ok', 'info', 'The price holds the target rate at ' + econ.effectiveRate + ' per hour.', econ.rateGapPct);
      }
    }

    if (pct(o.adminPct) === 0) {
      flag('no-admin', 'amber', 'Admin, PM and client comms are priced at zero. Most studios spend 15-25% of production hours there.', 0);
    }
    if (pct(o.contingencyPct) === 0) {
      flag('no-contingency', 'amber', 'No contingency in the hours. A fixed price with no buffer means every surprise is yours.', 0);
    }
    if (nonNeg(o.revRounds) === 0 || nonNeg(o.revHoursPerRound) === 0) {
      flag('no-revisions', 'amber', 'No revision allowance priced in. Either cap revisions in writing or price a round.', 0);
    }
    if (nonNeg(o.paymentDays) > 30) {
      flag('long-payment', 'amber',
        'Cash arrives in ' + nonNeg(o.paymentDays) + ' days. At ' + nonNeg(o.annualRatePct) + '% a year that wait costs ' +
        paymentTermsCost(o).carryingCost + '.', nonNeg(o.paymentDays));
    }
    if (nonNeg(o.paymentDays) === 0 && nonNeg(o.fee) > 0) {
      flag('no-terms', 'info', 'No payment terms entered: assume 30 days unless the contract says otherwise.', 0);
    }
    if (nonNeg(o.unapprovedHours) > 0) {
      var leak = unpaidScope({ requests: [{ hours: nonNeg(o.unapprovedHours) }], rate: nonNeg(o.targetRate) || econ.effectiveRate, fee: econ.fee });
      flag('unapproved-scope', leak.shareOfFeePct !== null && leak.shareOfFeePct >= 10 ? 'red' : 'amber',
        nonNeg(o.unapprovedHours) + ' hours of work are already in the project without an approved change: ' +
        leak.value + ' at the project rate' + (leak.shareOfFeePct === null ? '.' : ' (' + leak.shareOfFeePct + '% of the fee).'),
        leak.value);
    }

    var reds = flags.filter(function (f) { return f.severity === 'red'; }).length;
    var ambers = flags.filter(function (f) { return f.severity === 'amber'; }).length;

    return {
      econ: econ,
      flags: flags,
      red: reds,
      amber: ambers,
      verdict: reds > 0 ? 'do-not-send' : (ambers > 0 ? 'look-again' : 'send')
    };
  }

  /* ---------- 6. Portfolio: what happened across projects ---------- */

  /**
   * portfolioSummary — the monthly view of a studio's change-order discipline.
   * projects: [{ name, fee, estHours, adminPct, revRounds, revHoursPerRound, contingencyPct,
   *              changes: [{ hours, price, status: 'approved'|'pending'|'declined' }] }]
   */
  function portfolioSummary(input) {
    var o = input || {};
    var projects = Array.isArray(o.projects) ? o.projects : [];

    var totals = { fee: 0, hours: 0, approvedValue: 0, pendingValue: 0, declinedValue: 0, approvedCount: 0, changes: 0 };

    var rows = projects.map(function (p) {
      var econ = quoteEconomics(p || {});
      var changes = Array.isArray(p && p.changes) ? p.changes : [];
      var approved = 0, pending = 0, declined = 0, approvedCount = 0;

      changes.forEach(function (c) {
        var price = nonNeg(c && c.price);
        var status = (c && c.status) || 'pending';
        if (status === 'approved') { approved += price; approvedCount += 1; }
        else if (status === 'declined') declined += price;
        else pending += price;
      });

      totals.fee += econ.fee;
      totals.hours += econ.totalHours;
      totals.approvedValue += approved;
      totals.pendingValue += pending;
      totals.declinedValue += declined;
      totals.approvedCount += approvedCount;
      totals.changes += changes.length;

      return {
        name: (p && p.name) || 'Untitled project',
        fee: econ.fee,
        totalHours: econ.totalHours,
        effectiveRate: econ.effectiveRate,
        effectiveRateWithChanges: round(safeDiv(econ.fee + approved, econ.totalHours, 0), 2),
        approvedValue: round(approved, 2),
        pendingValue: round(pending, 2),
        declinedValue: round(declined, 2),
        approvedCount: approvedCount,
        changeCount: changes.length,
        changeRatePct: changes.length > 0 ? round(approvedCount / changes.length * 100, 0) : null
      };
    });

    return {
      projects: rows,
      totals: {
        fee: round(totals.fee, 2),
        hours: round(totals.hours, 2),
        approvedValue: round(totals.approvedValue, 2),
        pendingValue: round(totals.pendingValue, 2),
        declinedValue: round(totals.declinedValue, 2),
        approvedCount: totals.approvedCount,
        changeCount: totals.changes,
        approvalRatePct: totals.changes > 0 ? round(totals.approvedCount / totals.changes * 100, 0) : null,
        changeRevenueSharePct: totals.fee > 0 ? round(totals.approvedValue / totals.fee * 100, 1) : null,
        blendedRate: round(safeDiv(totals.fee + totals.approvedValue, totals.hours, 0), 2)
      }
    };
  }

  /* ---------- 7. Formats ---------- */

  function money(n, currency) {
    // Manual grouping: toLocaleString depends on the runtime's ICU data, which is
    // not present in every environment this file runs in (offline app, embedded JS).
    var v = num(n);
    var cur = currency || '';
    var fixed = Math.abs(v).toFixed(2);
    var parts = fixed.split('.');
    var whole = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (v < 0 ? '-' : '') + cur + whole + '.' + parts[1];
  }

  return {
    VERSION: VERSION,
    quoteEconomics: quoteEconomics,
    maxProductionHours: maxProductionHours,
    changeOrderPrice: changeOrderPrice,
    unpaidScope: unpaidScope,
    paymentTermsCost: paymentTermsCost,
    taxReserve: taxReserve,
    minimumRate: minimumRate,
    auditQuote: auditQuote,
    portfolioSummary: portfolioSummary,
    money: money,
    _round: round,
    _roundUpTo: roundUpTo
  };
}));
