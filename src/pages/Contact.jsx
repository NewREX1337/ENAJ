// src/pages/Contact.jsx
import "../Contact.css";

export default function Contact() {
  return (
    <div className="contact-container">
      <h1 className="BASLIK">CONTACT</h1>

      <div className="contact-grid">
        <a href="mailto:enajdesign2@gmail.com" className="contact-box">
          E-mail
        </a>
        <a href="https://discord.gg/twgnjtrtva" target="_blank"  className="contact-box">
          Discord
        </a>
        <a href="https://steamcommunity.com/id/enajdesign" target="_blank" className="contact-box">
          Steam
        </a>
        <a href="https://buymeacoffee.com/enajdesign" target="_blank" className="contact-box">
          Buymeacoffee
        </a>
        <a href="https://www.instagram.com/enajdesignservices/" target="_blank" className="contact-box">
          Instagram
        </a>
      </div>

      <div className="odeme-yontemi">
        <h2>ORDER / PAYMENT METHODS</h2>
        <div className="payment-box">
          <p>TEAM FORTRESS 2 KEYS</p>
          <p>CS 2 ITEMS AND STEAM BALANCE</p>
          <small>70% accept for cs2 items, 60% accept for steam balance</small>
          <p className="uyari">COMMISSIONS ARE NON-REFUNDABLE!</p>
        </div>
      </div>
    </div>
  );
}
