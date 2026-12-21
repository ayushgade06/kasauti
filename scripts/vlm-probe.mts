/** One live verification call on local files, to check the live path and its cost. Usage: tsx --conditions=react-server scripts/vlm-probe.mts product.jpg person.jpg result.jpg */
import fs from "node:fs";
import { verify } from "../src/lib/claude/verify";
import { costOf } from "../src/lib/claude/budget";
const [prod, person, result] = process.argv.slice(2);
const out = await verify({
  renderId: "probe", productName: "probe",
  card: { garment_type: "lehenga_set", api_category: "full_outfit", components: ["lehenga", "blouse", "dupatta"], primary_colours: [{ name: "royal blue", approx_hex: "#2f5d9b" }], fabric_guess: "georgette", length: "floor", sleeve: "elbow", neckline: "round", closure: "unknown", fit: "flared", key_details: [{ name: "mirror and thread embroidery", location: "blouse" }], notes: "" },
  product: fs.readFileSync(prod), person: fs.readFileSync(person), result: fs.readFileSync(result),
});
console.log(JSON.stringify(out, null, 1));
if (out.ok) console.log("cost $", costOf({ input_tokens: out.inputTokens, output_tokens: out.outputTokens }).toFixed(4));
process.exit(0);
