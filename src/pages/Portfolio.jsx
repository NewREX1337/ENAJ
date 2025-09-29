import React, { useState } from "react";
import "../Portfolio.css";

const Portfolio = () => {
  const [activeTab, setActiveTab] = useState("artwork");

  return (
    <div className="Portfolio">
      <h1 className="BASLIK">STEAM DESIGNS</h1>

      {/* Butonlar */}
      <div className="portfolio-links">
        <button 
          className={activeTab === "artwork" ? "active" : ""} 
          onClick={() => setActiveTab("artwork")}
        >
          ARTWORK / WORKSHOP
        </button>
        <button 
          className={activeTab === "triple" ? "active" : ""} 
          onClick={() => setActiveTab("triple")}
        >
          TRIPLE WORKSHOP
        </button>
      </div>

     
      <div className="icerikler">
        {activeTab === "artwork" && (
          <div className="çizim">
            <img src="/public/artworks/1.gif" alt="Artwork 1" onContextMenu={(e) => e.preventDefault()} />
            <img src="/public/artworks/2.gif" alt="Artwork 2" onContextMenu={(e) => e.preventDefault()}/>
            <img src="/public/artworks/3.gif" alt="Artwork 3" onContextMenu={(e) => e.preventDefault()}/>
            <img src="/public/artworks/4.gif" alt="Artwork 4" onContextMenu={(e) => e.preventDefault()}/>
            <img src="/public/artworks/5.gif" alt="Artwork 5" onContextMenu={(e) => e.preventDefault()}/>
            <img src="/public/artworks/6.webp" alt="Artwork 6" onContextMenu={(e) => e.preventDefault()}/>
            <img src="/public/artworks/7.webp" alt="Artwork 6" onContextMenu={(e) => e.preventDefault()}/>
            <img src="/public/artworks/8.gif" alt="Artwork 5" onContextMenu={(e) => e.preventDefault()}/>
            <img src="/public/artworks/9.gif" alt="Artwork 6" onContextMenu={(e) => e.preventDefault()}/>


          </div>
        )}

        {activeTab === "triple" && (
          <div className="üçlü">
            <img src="/artworks/art1.gif" alt="Triple 1" />
          </div>
        )}
      </div>
    </div>
  );
};

export default Portfolio;