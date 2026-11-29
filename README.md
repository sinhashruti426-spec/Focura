# FOCURA — Smart Focus & Productivity Platform

A React + Vite student productivity platform featuring real-time webcam presence detection, a Pomodoro focus studio, daily & weekly goals, a Focus Arcade, and Supabase cloud sync.

## Features
- **Authentication & Cloud Sync:** Email sign-up/login and per-user progress persistence powered by Supabase (`user_progress` with Row Level Security).
- **Real-Time Webcam Presence Detection (MediaPipe):** Uses `@mediapipe/tasks-vision` locally in the browser—pauses the timer automatically when you step away, resumes if you return within 10 minutes, and ends the session while logging verified active minutes after 10 minutes of absence. Video frames are never stored or uploaded.
- **Pomodoro Focus Studio:** Focus (25 min), Short Break (5 min), and Long Break (15 min) modes with customizable durations and rounds.
- **Tasks, Goals & Focus Tree:** To-do list (+1 coin per completed task), 8-hour daily goal (+5 bonus coins), configurable weekly goal (+20 bonus coins), and a multi-stage growing Focus Tree.
- **Focus Arcade:** Spend earned coins to unlock Sudoku, Memory Match, Quick Math, and Word Scramble.

## Run Locally in VS Code

1. Open the project folder in VS Code and open **Terminal → New Terminal**.
2. Install dependencies:
   ```bash
   npm run dev