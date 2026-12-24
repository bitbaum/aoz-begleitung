import { BRAND } from '@/lib/config/brand'
import type { MarketingCopy, MarketingRegisters } from './marketing-types'

/** English, translated from `marketing.de.ts`: same claims, no stronger. */
const clients = BRAND.abroad.en.clients

const PLACEMENT_COPY: MarketingCopy = {
  headline: 'Arrive, live, move forward.',
  subline: `One app for ${clients} and the team that supports them. Both see the same picture.`,
  ctaPrimary: 'Sign in',
  ctaNote: 'You get access with the invitation from your contact person.',
  ctaDemo: 'Open the demo',

  storyTitle: 'One matter, two sides',
  story: [
    {
      side: 'client',
      title: 'The heating is off',
      body: 'She reports it on her phone, in her own language.',
    },
    {
      side: 'team',
      title: 'It is in the inbox',
      body: 'The person in charge sees it in the morning and takes it on.',
    },
    {
      side: 'client',
      title: 'New for you',
      body: 'She reads what became of it, without having to ask.',
    },
  ],

  clientsTitle: `For ${clients}`,
  clientsLead: 'On the phone, in their own language.',
  forClients: [
    {
      icon: 'message',
      title: 'Questions and answers',
      body: 'A message to the team. The answer comes back in the same place.',
    },
    {
      icon: 'alert',
      title: 'Report something',
      body: 'What is broken or bothers you. You see what becomes of it.',
    },
    {
      icon: 'home',
      title: 'Home',
      body: 'Chores, rules and dates of the flat, visible to everyone alike.',
    },
    {
      icon: 'opportunities',
      title: 'Work, courses, volunteering',
      body: 'Find a place, apply, and see where the application stands.',
      module: 'integration',
    },
    {
      icon: 'volunteer',
      title: 'Tandem',
      body: 'Practise what helps, in pairs. Both say yes before anything is shared.',
      module: 'tandem',
    },
    {
      icon: 'clipboard',
      title: 'Your own papers',
      body: 'Keep your insurance, doctors and deadlines yourself.',
      module: 'personalFacts',
    },
    {
      icon: 'shop',
      title: 'Marketplace',
      body: 'Pass on things and help, from house to house.',
      module: 'marketplace',
    },
  ],

  teamTitle: 'For the team',
  teamLead: 'The day starts with what is waiting.',
  forTeam: [
    {
      icon: 'inbox',
      title: 'One inbox',
      body: 'Messages, reports, requests and deadlines in one place.',
    },
    {
      icon: 'users',
      title: 'The person at the centre',
      body: 'Housing, appointments, goals and history on one page.',
    },
    {
      icon: 'puzzle',
      title: 'A fitting place',
      body: 'Suggestions for free rooms, with reasons. People decide.',
    },
    {
      icon: 'building',
      title: 'The houses',
      body: 'Occupancy, repairs, transfers and move-ins.',
    },
    {
      icon: 'scroll',
      title: 'Living together',
      body: 'See conflicts early, record the steps, follow up.',
    },
    {
      icon: 'chart',
      title: 'Accountable',
      body: 'Every placement is logged, every suggestion explained.',
    },
  ],

  languagesTitle: 'In the language someone really reads',

  ethicsTitle: 'What is never recorded',
  ethicsBody: 'What is not recorded cannot be used against anyone.',
  neverTracked: [
    'Medical diagnoses',
    'Asylum procedure: status and decision',
    'Religion and political beliefs',
    'Personal history unrelated to housing',
  ],

  surfaceTitle: 'See every area',
  surfaceStaffNote: 'The team works in German, so its menu is shown in German.',

  readTitle: 'Read more',
  blogLink: 'All articles (in German)',
  aiLink: 'Where AI helps and what it does not see',
}

const HOUSEHOLD_COPY: MarketingCopy = {
  headline: 'The flat you can agree on.',
  subline: 'Who cleans, who paid, what goes? All in one place, the same for everyone.',
  ctaPrimary: 'Sign in',
  ctaNote: 'You get access with the invitation link from your flat.',
  ctaDemo: 'Open the demo',

  storyTitle: 'One expense, everyone knows',
  story: [
    { side: 'client', title: 'Somebody buys cleaning supplies', body: 'Enter the amount, done.' },
    { side: 'team', title: 'The shares are there', body: 'Everyone sees who owes whom what.' },
  ],

  clientsTitle: 'Day to day',
  clientsLead: 'Write it down, agree, look it up.',
  forClients: [
    {
      icon: 'calendar',
      title: 'Chores',
      body: 'Cleaning, rubbish, shopping. Who did it is written there.',
    },
    {
      icon: 'wallet',
      title: 'Expenses',
      body: 'Enter it and the shares are worked out. You see who owes whom.',
    },
    {
      icon: 'event',
      title: 'Dates',
      body: 'A flat evening or a meeting, with replies.',
    },
  ],

  teamTitle: 'Together',
  teamLead: 'Agreements everyone remembers the same way.',
  forTeam: [
    {
      icon: 'vote',
      title: 'Decide',
      body: 'Make a proposal, vote, write it down.',
    },
    {
      icon: 'scroll',
      title: 'House rules',
      body: 'What applies is in one place, and every change is visible.',
    },
    {
      icon: 'alert',
      title: 'When it gets stuck',
      body: 'Raise something before it becomes an argument.',
    },
  ],

  languagesTitle: 'In the language you really read',

  ethicsTitle: 'What is never recorded',
  ethicsBody: 'An app for the flat does not need to know who you are.',
  neverTracked: [
    'Medical diagnoses',
    'Residence status',
    'Religion and political beliefs',
    'Who argues with whom, as a score',
  ],

  surfaceTitle: 'See every area',
  surfaceStaffNote: 'The administration works in German, so its menu is shown in German.',

  readTitle: 'Read more',
  blogLink: 'All articles (in German)',
  aiLink: 'Where AI helps and what it does not see',
}

export const marketingEn: MarketingRegisters = {
  placement: PLACEMENT_COPY,
  household: HOUSEHOLD_COPY,
}
