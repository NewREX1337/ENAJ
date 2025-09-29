import React from "react";
import "./Bar.css";

const Bar = () => {
  return (
    <nav className="bar">
      <div className="bar-links">
        <a href="/">Home</a>
        <a href="/portfolio">Portfolio</a>
        <a href="/contact">Contact</a>
      </div>
    </nav>
  );
};

export default Bar;