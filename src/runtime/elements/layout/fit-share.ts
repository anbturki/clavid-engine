import { createContext, useContext } from "react";

type Member = { size: number; apply: (size: number) => void };

/** Texts in one group that fit together: each fits itself, then all take the smallest size. */
export type FitShare = {
  join: (id: string, member: Member) => void;
  leave: (id: string) => void;
  settle: () => void;
};

export const createFitShare = (): FitShare => {
  const members = new Map<string, Member>();
  return {
    join: (id, member) => {
      members.set(id, member);
    },
    leave: (id) => {
      members.delete(id);
    },
    settle: () => {
      if (members.size === 0) return;
      const smallest = Math.min(...[...members.values()].map((m) => m.size));
      for (const member of members.values()) member.apply(smallest);
    },
  };
};

export const FitShareContext = createContext<FitShare>(createFitShare());
export const useFitShare = () => useContext(FitShareContext);
