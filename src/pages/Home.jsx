import React from "react";
import "../Home.css";
import Slider from "react-slick";

export default function Home() {

  const artworks = [
    "/artworks/1.gif",
    "/artworks/2.gif",
    "/artworks/3.gif",
    "/artworks/4.gif",
    "/artworks/5.gif",
    "/artworks/6.webp",
    "/artworks/7.webp",
  ];

  // react-slick ayarları
  const settings = {
    
    dots: false,            // noktalar yok
    infinite: true,         // sonsuz döngü
    speed: 500,             // geçiş süresi
    slidesToShow: 3,        // aynı anda görünen
    slidesToScroll: 1,      // kaydırmada 1 tane ilerlesin
    swipeToSlide: true,     // dokunarak kaydırma
    autoplay: true,    
        
    responsive: [
      {
        breakpoint: 768, 
        settings: {
          slidesToShow: 2,
        },
      },
      {
        breakpoint: 480, 
        settings: {
          slidesToShow: 1,
        },
      },
    ],
  };

  return (
    <div className="home">
      <h1 className="BASLIK">ENAJ DESIGNS</h1>
      <p className="anasayfa-aciklamasi">
        From animated Steam artworks to banners and designs for Discord and
        Twitch, I ensure every piece is crafted to reflect your unique style. I
        work fast and start on your project immediately once it's your turn in
        the queue — quality and efficiency guaranteed.
      </p>

      <a href="/contact">
        <button className="yonlendirme">Place Your Commission Order</button>
      </a>

      
      <div className="son-eklenenler">
        <h2>Latest Designs</h2>
        <div className="son-eklenenler-slider">
          <Slider {...settings}>
            {artworks.map((src, index) => (
              <div key={index}>
                <img
                  src={src}
                  alt={`Son Eklenen ${index + 1}`}
                  onContextMenu={(e) => e.preventDefault()}
                />
              </div>
            ))}
          </Slider>
        </div>
      </div>
    </div>
  );
}