export const countries = [['KSA', 'KSA'], ['UAE', 'UAE'], ['EGY', 'Egypt']];
export const countryEligible = (profile, eligible) => !eligible || countries.every(([id]) => eligible.includes(id)) || eligible.includes(profile?.basedIn);
export const countryLabel = code => countries.find(([id]) => id === code)?.[1] || 'Not set';
export function countryFlag(code) {
  const shapes = {
    KSA: '<path fill="#17673d" d="M0 0h30v20H0z"/><path fill="white" d="M8 6h2v4h2V6h2v4h2V6h2v4h3V6h2v6H8zM8 15h15v1H8z"/>',
    UAE: '<path fill="#fff" d="M0 0h30v20H0z"/><path fill="#197444" d="M0 0h30v7H0z"/><path fill="#141414" d="M0 14h30v6H0z"/><path fill="#b4373b" d="M0 0h8v20H0z"/>',
    EGY: '<path fill="#fff" d="M0 0h30v20H0z"/><path fill="#b4373b" d="M0 0h30v7H0z"/><path fill="#141414" d="M0 14h30v6H0z"/><path fill="#b7994b" d="m15 8 3 1-1 3h-4l-1-3z"/>'
  };
  return shapes[code] ? `<svg class="country-flag" viewBox="0 0 30 20" aria-hidden="true">${shapes[code]}</svg>` : '';
}
