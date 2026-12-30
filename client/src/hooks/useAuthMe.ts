"use client";

import { useEffect, useState } from "react";
import { fetchAuthMe } from "@/api/auth";

export const useAuthMe = (enabled: boolean = true) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<any>(null);

  const refetch = async () => {
    try {
      setLoading(true);
      setError(null);

      const res = await fetchAuthMe();
      setData(res);

      return res;
    } catch (err) {
      setError(err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (enabled) refetch();
  }, [enabled]);

  return { data, loading, error, refetch };
};
