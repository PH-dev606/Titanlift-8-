export interface Exercise {
  id: string;
  name: string;
  category: string;
}

export interface WorkoutSet {
  reps: number;
  weight: number;
  completed: boolean;
}

export interface ActiveExercise {
  exerciseId: string;
  name: string;
  sets: WorkoutSet[];
  notes?: string;
}

export interface WorkoutSession {
  id: string;
  templateId: string;
  templateName: string;
  date: string; // ISO String
  durationMs: number;
  exercises: ActiveExercise[];
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  description: string;
  exercises: string[]; // List of exercise IDs
}

export interface PersonalRecord {
  exerciseId: string;
  exerciseName: string;
  weight: number;
  reps: number;
  date: string;
}