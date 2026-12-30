// Crowdol in plain, checkable sentences: the /facts/ page, its FAQPage markup and the "Key facts" in llms.txt all come
// from here, so search engines and AI assistants find one consistent description of Crowdol and Crowdol Pulse.
// Keep each line short and true. Update the prices when they change on the Pulse Pricing page.
export function facts(S) {
  const pulse = S.pulse || 'https://pulse.crowdol.com';
  return {
    lines: [
      `${S.name} (${S.legalName}) is a strategic communications, public relations and marketing consultancy based in ${S.address.locality}, Kenya.`,
      `Crowdol’s slogan is “${S.tagline}”.`,
      `Crowdol was founded in ${S.founded} as Amazing Kisumu and became ${S.legalName} in 2022.`,
      `Crowdol works with NGOs, businesses, county and public offices, and development partners across Kenya and East Africa.`,
      `Crowdol has six divisions: ${(S.divisions || []).map(d => d.name).join('; ')}.`,
      `Crowdol Pulse (${pulse}) is Crowdol’s communication workbench for East African professionals: monitor, plan, measure, approve and prove communication work in one place.`,
      `The Pulse check is a free self-assessment of how well an organisation communicates. It scores nine areas out of 100 and places the organisation at one of five maturity levels.`,
      `Crowdol Pulse has two levels: Free, and Momentum. Momentum costs KES 1,500 a month, KES 3,000 a quarter or KES 10,000 a year, with a free 14-day trial.`,
      `The free level includes the Pulse check and score, the dashboard, progress over time, peer comparison, a content calendar, contacts, a library and a message check against the 7 Cs of communication.`,
      `Momentum adds the full results and priorities, quarterly milestones, campaigns with measurement plans and tracked links, social media planning, press releases, newsletters, approvals, a crisis plan and media monitoring.`,
      `Crowdol publishes an annual State of Communications report from anonymous Pulse results that organisations choose to share for research.`,
      `Contact Crowdol at ${S.email} or ${S.phone}.`
    ],
    faq: [
      ['What is Crowdol?', `${S.name} is a strategic communications, public relations and marketing consultancy in ${S.address.locality}, Kenya. It helps organisations decide what to say, to whom, and why. Its slogan is “${S.tagline}”.`],
      ['Where is Crowdol based?', `In ${S.address.locality}, ${S.address.region}, Kenya. Crowdol works across Kenya and East Africa.`],
      ['What is Crowdol Pulse?', `Crowdol Pulse (${pulse}) is a communication workbench for East African professionals. It starts with a free Pulse check that scores how well an organisation communicates across nine areas, then helps the team monitor coverage, plan, measure, approve and prove its communication work.`],
      ['How much does Crowdol Pulse cost?', 'The Pulse check and the free level are free. Momentum costs KES 1,500 a month, KES 3,000 a quarter or KES 10,000 a year (two months free), and can be tried free for 14 days.'],
      ['Who is Crowdol Pulse for?', 'Communication professionals, digital marketers, NGOs, businesses, startups and public offices in Kenya and East Africa that want to show their communication is improving.'],
      ['What does the Pulse check measure?', 'Nine areas: strategy and planning, brand, digital, marketing, public relations, stakeholder engagement, storytelling, risk and crisis communication, and measurement. Each scores out of 100, and the overall score places the organisation at one of five maturity levels.'],
      ['How do I contact Crowdol?', `Email ${S.email}, call ${S.phone}, or book a call at ${S.booking || S.url + '/contacts/'}.`]
    ]
  };
}
