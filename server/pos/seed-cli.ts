import "dotenv/config";
import { ensureSeedData } from "./seed";

ensureSeedData()
  .then(() => {
    console.log("POS seed check completed.");
    process.exit(0);
  })
  .catch(error => {
    console.error("POS seed failed:", error);
    process.exit(1);
  });
