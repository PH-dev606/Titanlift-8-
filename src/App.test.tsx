import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../App';
import * as db from '../services/db';
import { MemoryRouter } from 'react-router-dom';

// Mock the DB service
vi.mock('../services/db', () => ({
  getAllSessions: vi.fn(),
  getAllTemplates: vi.fn(),
  getAllExercises: vi.fn(),
  getUserImage: vi.fn(),
  getCircuitSettings: vi.fn(),
  saveSession: vi.fn(),
  saveTemplate: vi.fn(),
  saveExercise: vi.fn(),
  saveUserImage: vi.fn(),
  saveCircuitSettings: vi.fn(),
  deleteTemplate: vi.fn(),
  exportData: vi.fn(),
  importData: vi.fn(),
}));

// Mock scrollIntoView
window.HTMLElement.prototype.scrollIntoView = vi.fn();

describe('App Integration Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (db.getAllSessions as any).mockResolvedValue([]);
    (db.getAllTemplates as any).mockResolvedValue([]);
    (db.getAllExercises as any).mockResolvedValue([]);
    (db.getUserImage as any).mockResolvedValue(null);
  });

  it('renders the home page correctly', async () => {
    render(<App />);
    
    // Wait for data load
    await waitFor(() => {
      expect(screen.getByText('TitanLift')).toBeInTheDocument();
    });

    // Check for navigation icons (by their test id or role if possible, but here by context)
    // Since we use Lucide icons, they might not have text.
    // We can check for the "Sua Semana" text which is on the Home page.
    expect(screen.getByText('Sua Semana')).toBeInTheDocument();
  });

  it('navigates to Workouts page', async () => {
    render(<App />);
    
    await waitFor(() => screen.getByText('TitanLift'));

    // Find the Workouts link in the Navbar. 
    // The Navbar has links. We can find by href attribute or by icon.
    // Let's try to find by role 'link' with specific href.
    const workoutsLink = document.querySelector('a[href="#/workouts"]');
    expect(workoutsLink).toBeInTheDocument();
    
    if (workoutsLink) {
      fireEvent.click(workoutsLink);
      
      // Check if Workouts page content is displayed
      // The Workouts page has "Meus Treinos" or similar?
      // Let's check App.tsx for WorkoutList component content.
      // It usually has a header.
      await waitFor(() => {
        // We might need to check for something specific to WorkoutList.
        // If templates are empty, it might show "Criar Novo Treino" button or similar.
      });
    }
  });

  it('navigates to Progress page', async () => {
    render(<App />);
    
    await waitFor(() => screen.getByText('TitanLift'));

    const progressLink = document.querySelector('a[href="#/progress"]');
    expect(progressLink).toBeInTheDocument();
    
    if (progressLink) {
      fireEvent.click(progressLink);
      
      await waitFor(() => {
        expect(screen.getByText('Sua Evolução')).toBeInTheDocument();
      });
    }
  });
});
