import { createContext, useContext } from "react";
import { type Catalogue, PLATFORM_CATALOGUE } from "../../timeline";

export const CatalogueContext = createContext<Catalogue>(PLATFORM_CATALOGUE);
export const useCatalogue = () => useContext(CatalogueContext);
