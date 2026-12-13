import { useEffect, useState } from "react";
import api from "@/services/api";
import { useFarmDataRefresh } from "@/hooks/useFarmDataRefresh";

export type BreedingStockRow = {
  id: string;
  pig_id: string;
  tag_number?: string | null;
  breed?: string;
  gender?: string;
};

export function useBreedingStockList() {
  const [pigs, setPigs] = useState<BreedingStockRow[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchStock = () => {
    void api
      .get("/breeding-stock")
      .then((res) => setPigs(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  };
  useEffect(fetchStock, []);
  useFarmDataRefresh(fetchStock);

  return { pigs, loading };
}
