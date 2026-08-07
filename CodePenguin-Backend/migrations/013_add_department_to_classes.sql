-- Migration: Add department column to classes table
-- Run this against each org's dedicated database
ALTER TABLE classes ADD COLUMN IF NOT EXISTS department TEXT;
