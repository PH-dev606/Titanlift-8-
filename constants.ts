import { Exercise, WorkoutTemplate } from './types';

export const EXERCISES: Exercise[] = [
  { id: 'bench_press', name: 'Supino Reto (Barra)', category: 'Peito' },
  { id: 'inc_bench_press', name: 'Supino Inclinado (Halter)', category: 'Peito' },
  { id: 'pec_deck', name: 'Voador / Pec Deck', category: 'Peito' },
  { id: 'squat', name: 'Agachamento Livre', category: 'Pernas' },
  { id: 'leg_press', name: 'Leg Press 45', category: 'Pernas' },
  { id: 'leg_ext', name: 'Cadeira Extensora', category: 'Pernas' },
  { id: 'stiff', name: 'Stiff', category: 'Pernas' },
  { id: 'deadlift', name: 'Levantamento Terra', category: 'Costas' },
  { id: 'pull_down', name: 'Puxada Alta', category: 'Costas' },
  { id: 'row', name: 'Remada Curvada', category: 'Costas' },
  { id: 'shoulder_press', name: 'Desenvolvimento', category: 'Ombros' },
  { id: 'lat_raise', name: 'Elevação Lateral', category: 'Ombros' },
  { id: 'bicep_curl', name: 'Rosca Direta', category: 'Bíceps' },
  { id: 'tricep_pushdown', name: 'Tríceps Polia', category: 'Tríceps' },
  { id: 'crunch', name: 'Abdominal Supra', category: 'Abdômen' },
];

export const WORKOUT_TEMPLATES: WorkoutTemplate[] = [
  {
    id: 'push_day',
    name: 'Push (Empurrar)',
    description: 'Peito, Ombros e Tríceps',
    exercises: ['bench_press', 'inc_bench_press', 'shoulder_press', 'lat_raise', 'tricep_pushdown']
  },
  {
    id: 'pull_day',
    name: 'Pull (Puxar)',
    description: 'Costas, Bíceps e Trapézio',
    exercises: ['deadlift', 'pull_down', 'row', 'bicep_curl']
  },
  {
    id: 'leg_day',
    name: 'Legs (Pernas)',
    description: 'Quadríceps, Posterior e Panturrilha',
    exercises: ['squat', 'leg_press', 'leg_ext', 'stiff']
  },
  {
    id: 'full_body',
    name: 'Full Body',
    description: 'Corpo inteiro básico',
    exercises: ['squat', 'bench_press', 'row', 'shoulder_press']
  }
];