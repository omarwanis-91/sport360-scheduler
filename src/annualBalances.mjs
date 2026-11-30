const cairoYear = new Intl.DateTimeFormat('en', { timeZone: 'Africa/Cairo', year: 'numeric' });
export const annualYear = (now = new Date()) => Number(cairoYear.format(now));

export function annualCharges(dates, chargeYear) {
  return dates.reduce((years, date) => {
    const year = chargeYear || Number(date.slice(0, 4));
    years[year] = (years[year] || 0) + 1;
    return years;
  }, {});
}

// Production performs these operations in PostgreSQL. These helpers mirror them for demo/preview.
export function syncDemoAnnualBalances(state, now = new Date()) {
  const year = annualYear(now);
  const initializing = !state.annualBalances;
  state.annualBalances ||= [];
  for (const profile of state.profiles) {
    profile.annualBalanceYear ||= year;
    let balance = state.annualBalances.find(b => b.profileId === profile.id && b.year === profile.annualBalanceYear);
    if (!balance) {
      balance = { profileId: profile.id, year: profile.annualBalanceYear, allowance: profile.yearlyVacationDays, remaining: profile.remainingVacationDays, carried: profile.annualCarriedDays || 0, source: 'opening' };
      state.annualBalances.push(balance);
    }
    Object.assign(balance, { allowance: profile.yearlyVacationDays, remaining: profile.remainingVacationDays, carried: profile.annualCarriedDays || 0 });
    if (initializing) {
      const legacyDates = (state.scheduleOverrides || []).filter(o => o.profileId === profile.id && o.statusId === 'vacation'
        && Number(o.date.slice(0,4)) > profile.annualBalanceYear && state.vacationRequests?.some(r =>
          r.profileId === profile.id && r.status === 'approved' && o.note === `Vacation request ${r.id}`)).map(o => o.date);
      for (const [futureYear, days] of Object.entries(annualCharges(legacyDates))) {
        state.annualBalances.push({ profileId: profile.id, year: Number(futureYear), allowance: profile.yearlyVacationDays,
          remaining: profile.yearlyVacationDays - days, source: 'advance' });
      }
    }
    for (const future of state.annualBalances.filter(b => b.profileId === profile.id && b.year > profile.annualBalanceYear)) {
      const remaining = future.remaining + profile.yearlyVacationDays - future.allowance;
      Object.assign(future, { allowance: profile.yearlyVacationDays, remaining });
    }
    for (let next = profile.annualBalanceYear + 1; next <= year; next++) {
      let renewal = state.annualBalances.find(b => b.profileId === profile.id && b.year === next);
      if (!renewal) {
        renewal = { profileId: profile.id, year: next, allowance: profile.yearlyVacationDays, remaining: profile.yearlyVacationDays, source: 'renewal' };
        state.annualBalances.push(renewal);
      }
      renewal.source = 'renewal';
      const prior = state.annualBalances.find(b => b.profileId === profile.id && b.year === next - 1);
      renewal.remaining += prior.remaining - (renewal.carried || 0);
      renewal.carried = prior.remaining;
      Object.assign(profile, { annualBalanceYear: next, remainingVacationDays: renewal.remaining, annualCarriedDays: renewal.carried });
      state.auditLog ||= [];
      state.auditLog.push({ id: `annual-renewal:${profile.id}:${next}`, actorId: null, action: 'annual.year_renewed',
        entityType: 'profile', entityId: profile.id, detail: `${next}: ${renewal.remaining}/${renewal.allowance} Annual days`, createdAt: now.toISOString() });
    }
  }
  return state;
}

export function annualBalanceImpact(state, profile, dates, charges = annualCharges(dates)) {
  const currentYear = profile.annualBalanceYear || annualYear();
  return Object.entries(charges).map(([yearText, days]) => {
    const year = Number(yearText);
    const saved = state.annualBalances?.find(b => b.profileId === profile.id && b.year === year);
    const before = saved?.remaining ?? (year === currentYear ? profile.remainingVacationDays : year > currentYear ? profile.yearlyVacationDays : null);
    return { year, days, before, after: before === null ? null : before - days };
  });
}

export function deductDemoAnnual(state, profile, dates, chargeYear) {
  const charges = annualCharges(dates, chargeYear);
  const impact = annualBalanceImpact(state, profile, dates, charges);
  if (!dates.length) throw new Error('No eligible working days remain in this annual request.');
  const invalid = impact.find(part => part.after === null);
  if (invalid) throw new Error(`Insufficient or unavailable Annual balance for ${invalid.year}.`);
  state.annualBalances ||= [];
  for (const part of impact) {
    let balance = state.annualBalances.find(b => b.profileId === profile.id && b.year === part.year);
    if (!balance) {
      balance = { profileId: profile.id, year: part.year, allowance: profile.yearlyVacationDays, remaining: part.before, source: 'advance' };
      state.annualBalances.push(balance);
    }
    balance.remaining = part.after;
    propagateDemoAnnualCarry(state, profile, part.year, -part.days);
  }
  return charges;
}

export function propagateDemoAnnualCarry(state, profile, year, delta) {
  for (const balance of (state.annualBalances || []).filter(b => b.profileId === profile.id && b.year > year).sort((a,b) => a.year-b.year)) {
    if (balance.year !== year + 1 || balance.source !== 'renewal') break;
    balance.carried = (balance.carried || 0) + delta;
    balance.remaining += delta;
    year = balance.year;
  }
  const current = state.annualBalances?.find(b => b.profileId === profile.id && b.year === profile.annualBalanceYear);
  if (current) Object.assign(profile, { remainingVacationDays: current.remaining, annualCarriedDays: current.carried || 0 });
}
