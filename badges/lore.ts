import type { BadgeDef } from './types';

/** Famous MIT classes, by current number (old numbers noted). Cross-listed aliases count too. */
export const LEGENDS: Record<string, string> = {
  '8.01': 'Physics I', '8.02': 'Physics II', '18.01': 'Calculus I', '18.02': 'Calculus II',
  '18.03': 'Differential Equations', '18.06': 'Linear Algebra', '18.600': 'Probability and Random Variables',
  '3.091': 'Solid-State Chemistry', '5.111': 'Principles of Chemical Science', '5.112': 'Principles of Chemical Science',
  '7.012': 'Introductory Biology', '7.014': 'Introductory Biology', '16.00': 'Introduction to Aerospace',
  '2.007': 'Design and Manufacturing I (robot competition)',
  '6.100A': 'Intro to Python (was 6.0001)', '6.1010': 'Fundamentals of Programming (was 6.009)',
  '6.1040': 'Software Design (was 6.170)', '6.1200': 'Math for CS (was 6.042)', '6.1210': 'Introduction to Algorithms (was 6.006)',
  '6.1220': 'Design and Analysis of Algorithms (was 6.046)', '6.1800': 'Computer Systems Engineering (was 6.033)',
  '6.1910': 'Computation Structures (was 6.004)', '6.2050': 'Digital Systems Lab (was 6.111)', '6.3900': 'Intro to Machine Learning (was 6.036)',
};

/** MIT lore badges (famous classes). */
export const LORE_BADGES: BadgeDef[] = [
  {
    id: 'LEGEND', label: 'Legend', emoji: '🏆', fixedScore: 40_000, description: 'A famous MIT class.',
    check: (c) => c.id in LEGENDS || c.aliases.some((a) => a in LEGENDS),
    contributors: () => ({ type: 'whole' }),
    tests: { match: ['8.01', '6.1210'], reject: ['18.701', '6.1211'] },
  },
];
