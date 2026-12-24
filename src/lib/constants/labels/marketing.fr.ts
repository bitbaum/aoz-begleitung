import { BRAND } from '@/lib/config/brand'
import type { MarketingCopy, MarketingRegisters } from './marketing-types'

/** French, translated from `marketing.de.ts`: same claims, no stronger. */
const clients = BRAND.abroad.fr.clients

const PLACEMENT_COPY: MarketingCopy = {
  headline: 'Arriver, habiter, avancer.',
  subline: `Une application pour les ${clients} et l’équipe à leurs côtés. Tout le monde voit la même chose.`,
  ctaPrimary: 'Se connecter',
  ctaNote: 'L’accès se fait sur invitation de votre personne de contact.',
  ctaDemo: 'Ouvrir la démo',

  storyTitle: 'Une demande, deux côtés',
  story: [
    {
      side: 'client',
      title: 'Le chauffage est en panne',
      body: 'Elle le signale sur son téléphone, dans sa langue.',
    },
    {
      side: 'team',
      title: 'C’est dans la boîte',
      body: 'La personne responsable le voit le matin et s’en charge.',
    },
    {
      side: 'client',
      title: 'Nouveau pour vous',
      body: 'Elle lit la suite donnée, sans devoir demander.',
    },
  ],

  clientsTitle: `Pour les ${clients}`,
  clientsLead: 'Sur le téléphone, dans leur propre langue.',
  forClients: [
    {
      icon: 'message',
      title: 'Questions et réponses',
      body: 'Un message à l’équipe. La réponse arrive au même endroit.',
    },
    {
      icon: 'alert',
      title: 'Signaler',
      body: 'Ce qui est cassé ou dérange. On voit la suite donnée.',
    },
    {
      icon: 'home',
      title: 'Chez soi',
      body: 'Tâches, règles et dates du logement, visibles pour tout le monde.',
    },
    {
      icon: 'opportunities',
      title: 'Travail, cours, bénévolat',
      body: 'Trouver une place, postuler et voir où en est la candidature.',
      module: 'integration',
    },
    {
      icon: 'volunteer',
      title: 'Tandem',
      body: 'S’exercer à deux. Les deux disent oui avant que quoi que ce soit soit partagé.',
      module: 'tandem',
    },
    {
      icon: 'clipboard',
      title: 'Ses propres documents',
      body: 'Noter soi-même assurance, médecins et délais.',
      module: 'personalFacts',
    },
    {
      icon: 'shop',
      title: 'Petites annonces',
      body: 'Donner des objets et un coup de main, d’une maison à l’autre.',
      module: 'marketplace',
    },
  ],

  teamTitle: 'Pour l’équipe',
  teamLead: 'La journée commence par ce qui attend.',
  forTeam: [
    {
      icon: 'inbox',
      title: 'Une seule boîte',
      body: 'Messages, signalements, demandes et délais au même endroit.',
    },
    {
      icon: 'users',
      title: 'La personne au centre',
      body: 'Logement, rendez-vous, objectifs et parcours sur une page.',
    },
    {
      icon: 'puzzle',
      title: 'Une place qui convient',
      body: 'Des propositions de chambres, avec les raisons. Des humains décident.',
    },
    {
      icon: 'building',
      title: 'Les maisons',
      body: 'Occupation, réparations, transferts et emménagements.',
    },
    {
      icon: 'scroll',
      title: 'Vivre ensemble',
      body: 'Voir tôt les conflits, noter les étapes, assurer le suivi.',
    },
    {
      icon: 'chart',
      title: 'Vérifiable',
      body: 'Chaque placement est consigné, chaque proposition expliquée.',
    },
  ],

  languagesTitle: 'Dans la langue que l’on lit vraiment',

  ethicsTitle: 'Ce qui n’est jamais enregistré',
  ethicsBody: 'Ce qui n’est pas enregistré ne peut être utilisé contre personne.',
  neverTracked: [
    'Diagnostics médicaux',
    'Procédure d’asile : état et décision',
    'Religion et opinions politiques',
    'Histoire personnelle sans lien avec le logement',
  ],

  surfaceTitle: 'Voir tous les espaces',
  surfaceStaffNote: 'L’équipe travaille en allemand : son menu est donc affiché en allemand.',

  readTitle: 'À lire',
  blogLink: 'Tous les articles (en allemand)',
  aiLink: 'Où l’IA aide et ce qu’elle ne voit pas',
}

const HOUSEHOLD_COPY: MarketingCopy = {
  headline: 'La coloc sur laquelle on se met d’accord.',
  subline: 'Qui nettoie, qui a payé, qu’est-ce qui vaut ? Tout au même endroit, pareil pour tous.',
  ctaPrimary: 'Se connecter',
  ctaNote: 'Tu reçois l’accès avec le lien d’invitation de ta coloc.',
  ctaDemo: 'Ouvrir la démo',

  storyTitle: 'Une dépense, tout le monde le sait',
  story: [
    {
      side: 'client',
      title: 'Quelqu’un achète des produits de nettoyage',
      body: 'Noter le montant, c’est tout.',
    },
    {
      side: 'team',
      title: 'Les parts sont calculées',
      body: 'Tout le monde voit qui doit quoi à qui.',
    },
  ],

  clientsTitle: 'Au quotidien',
  clientsLead: 'Noter, convenir, vérifier.',
  forClients: [
    {
      icon: 'calendar',
      title: 'Tâches',
      body: 'Ménage, poubelles, courses. On voit qui l’a fait.',
    },
    {
      icon: 'wallet',
      title: 'Dépenses',
      body: 'On inscrit, les parts sont calculées. On voit qui doit quoi à qui.',
    },
    {
      icon: 'event',
      title: 'Dates',
      body: 'Une soirée coloc ou une réunion, avec les réponses.',
    },
  ],

  teamTitle: 'Ensemble',
  teamLead: 'Des accords dont tout le monde se souvient pareil.',
  forTeam: [
    {
      icon: 'vote',
      title: 'Décider',
      body: 'Proposer, voter, noter.',
    },
    {
      icon: 'scroll',
      title: 'Règles',
      body: 'Ce qui vaut est au même endroit, et chaque changement est visible.',
    },
    {
      icon: 'alert',
      title: 'Quand ça coince',
      body: 'En parler avant que cela devienne une dispute.',
    },
  ],

  languagesTitle: 'Dans la langue que vous lisez vraiment',

  ethicsTitle: 'Ce qui n’est jamais enregistré',
  ethicsBody: 'Une application pour la coloc n’a pas besoin de savoir qui vous êtes.',
  neverTracked: [
    'Diagnostics médicaux',
    'Statut de séjour',
    'Religion et opinions politiques',
    'Qui se dispute avec qui, sous forme de note',
  ],

  surfaceTitle: 'Voir tous les espaces',
  surfaceStaffNote: 'L’administration travaille en allemand : son menu est donc en allemand.',

  readTitle: 'À lire',
  blogLink: 'Tous les articles (en allemand)',
  aiLink: 'Où l’IA aide et ce qu’elle ne voit pas',
}

export const marketingFr: MarketingRegisters = {
  placement: PLACEMENT_COPY,
  household: HOUSEHOLD_COPY,
}
