import globals from "globals";
import { library } from "./eslint/index.mjs";

export default [...library(), { languageOptions: { globals: globals.node } }];
