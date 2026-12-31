import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./styles.css";
import "./research.css";
import "./ml.css";
import "./theme.css";
import "./touch.css";
import { feel } from "./touch.js";

feel();
createRoot(document.getElementById("root")).render(<App />);
