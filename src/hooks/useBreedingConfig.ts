import { useState, useEffect } from 'react';
import api from '../services/api';
import { parseBreedingCycles } from '../lib/breedingConfig';
import { useFarmDataRefresh } from './useFarmDataRefresh';

export interface BreedingConfig {
  pregnancyCheck: number; // days to check pregnancy
  weaning: number;        // days from birth to weaning
  maturity: number;       // days from birth to maturity
  gestation: number;      // days from mating to farrowing
}

function readConfig(value?: unknown): BreedingConfig {
  const [pregnancy, weaning, maturity, gestation] = parseBreedingCycles(value);
  return {
    pregnancyCheck: Number(pregnancy.days),
    weaning: Number(weaning.days),
    maturity: Number(maturity.days),
    gestation: Number(gestation.days),
  };
}

/**
 * Fetches breeding cycle configuration from the backend settings API.
 * Falls back to sensible defaults if not configured.
 */
export function useBreedingConfig(): BreedingConfig {
  const [config, setConfig] = useState<BreedingConfig>(readConfig);

  const fetchConfig = () => {
    void api.get('/settings')
      .then(res => setConfig(readConfig(res.data?.breedingCycleConfig)))
      .catch(() => {});
  };
  useEffect(fetchConfig, []);
  useFarmDataRefresh(fetchConfig);

  return config;
}
