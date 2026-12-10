import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import fictionGenreImage from "../assets/Golden Moonlit Castle and Stardust Dragon.png";
import nonFictionGenreImage from "../assets/Mystical Celestial Scholar’s Still Life.png";
import technologyGenreImage from "../assets/Golden Science and Education Emblem.png";
import { GENRE_TAXONOMY,MAIN_GENRES } from "../data/books";

function Library() {
  const navigate = useNavigate();
  const [books, setBooks] = useState([]);
  const [selectedMainGenre,setSelectedMainGenre]=useState(null);
  const [selectedSubgenre,setSelectedSubgenre]=useState(null);
  const [searchQuery,setSearchQuery]=useState("");
  /* SEARCH AND FILTER LOGIC */
  const normalizedSearch = searchQuery.trim().toLowerCase();

  const displayedBooks=normalizedSearch?books.filter((book)=>{
    return[book.title,book.author,book.category,book.subcategory,
      ...(Array.isArray(book.genre_tags)?book.genre_tags:[])
    ].some((value)=>String(value||"")
    .toLowerCase()
    .includes(normalizedSearch));
  })
  :selectedMainGenre
  ?books.filter((book)=>{
    const matchesMainGenre=(book.category||"").trim().toLowerCase()===
      selectedMainGenre.toLowerCase();
    const matchesSubgenre=selectedSubgenre
      ?(book.subcategory||"").trim().toLowerCase()===selectedSubgenre.toLowerCase()
      :!GENRE_TAXONOMY[selectedMainGenre]?.hasSubgenres;
      return matchesMainGenre && matchesSubgenre;
  })
  :[];

  /* FETCH BOOKS */
  useEffect(()=>{
    const fetchBooks=async()=>{
      try{
        const response=await fetch("https://elysian-pages.onrender.com/books");
        if (!response.ok){
          throw new Error("Failed to fetch books");
        }
        const data=await response.json();
        console.log("BOOKS FROM BACKEND: ",data);
        setBooks(data);
      }
      catch (error){
        console.error("Error fetching books: ",error);
      }
    };
    fetchBooks();
  },[]);

  return (

    <div style={pageStyle}>

      {/* HEADER */}
      <div style={headerStyle}>

        <h1 style={logoStyle}>
          Public Library
        </h1>

        <button
          style={backBtn}
          onClick={() => navigate("/dashboard")}
        >
          Back
        </button>

      </div>
      {/* SEARCH BAR */}
      <div style={searchContainerStyle}>
        <input type="text"
        placeholder="Search by book title, author or category...."
        style={searchStyle}
        value={searchQuery}
        onChange={(e)=>{
          setSearchQuery(e.target.value);
          setSelectedMainGenre(null);
        }}/>
        {searchQuery.trim() && (
          <p style={searchInfoStyle}>
            {displayedBooks.length} result(s) found
          </p>
        )}
      </div>
      {/* EXPLORE MODE */}
      {!searchQuery.trim() && !selectedMainGenre && (
        <div style={genreSectionStyle}>
          <h2 style={genreHeadingStyle}>
            Explore The Library
          </h2>
          <p style={genreDescriptionStyle}>
            Choose a world you'd like to explore.
          </p>
          <div style={mainGenreGridStyle}>
            {/* FICTION */}
            <button
              type="button"
              style={mainGenreCardStyle}
              onClick={()=>{setSelectedMainGenre("Fiction");
                setSelectedSubgenre(null);
              }}
            >
              <img
                src={fictionGenreImage}
                alt="Moonlit fantasy castle with a dragon"
                style={genreImageStyle}
              />

              <div style={genreCardContentStyle}>
                <span style={genreCardTitleStyle}>
                  Fiction
                </span>

                <span style={genreCardDescriptionStyle}>
                  Fantasy, Mystery, Romance and more
                </span>
              </div>
            </button>

            {/* NON-FICTION */}
            <button
              type="button"
              style={mainGenreCardStyle}
              onClick={()=>{
                setSelectedMainGenre("Non-Fiction");
                setSelectedSubgenre(null);
              }}
            >
              <img
                src={nonFictionGenreImage}
                alt="Celestial scholar's collection of books and instruments"
                style={genreImageStyle}
              />

              <div style={genreCardContentStyle}>
                <span style={genreCardTitleStyle}>
                  Non-Fiction
                </span>

                <span style={genreCardDescriptionStyle}>
                  Psychology, Technology, Science and more
                </span>
              </div>
            </button>
            {/* TECHNOLOGY, SCIENCE AND ACADEMICS */}
            <button type="button"
            style={mainGenreCardStyle}
            onClick={()=>{
              setSelectedMainGenre("Technology, Science and Academics");
              setSelectedSubgenre(null);
            }}>
              <img src={technologyGenreImage}
              alt="Celestial collection of technology, science and academic books."
              style={{...genreImageStyle,
                transform:"scaleX(-1)"
              }}/>
              <div style={genreCardContentStyle}>
                <span style={genreCardTitleStyle}>
                  Technology, Science and Academics
                </span>
                <span style={genreCardDescriptionStyle}>
                  Programming, AI, Mathematics, Sience and more
                </span>
              </div>
            </button>
          </div>
        </div>
      )}
      {/* RESULTS/GENRE VIEW */}
      {(searchQuery.trim() || selectedMainGenre) && (
        <>
          <div style={genreSectionStyle}>
            <button
              type="button"
              style={backBtn}
              onClick={() => {
                if (searchQuery.trim()) {
                  setSearchQuery("");
                  setSelectedMainGenre(null);
                  setSelectedSubgenre(null);
                } else if (selectedSubgenre) {
                  setSelectedSubgenre(null);
                } else {
                  setSelectedMainGenre(null);
                }
              }}
            >
              ← Back
            </button>

            <h2 style={genreHeadingStyle}>
              {searchQuery.trim()
                ? "Search Results"
                : selectedSubgenre || selectedMainGenre}
            </h2>
          </div>

          {/* SUBGENRE SELECTION */}
          {!searchQuery.trim() &&
            selectedMainGenre &&
            GENRE_TAXONOMY[selectedMainGenre]?.hasSubgenres &&
            !selectedSubgenre && (
              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "20px",
                padding: "0 40px"
              }}>
                {GENRE_TAXONOMY[selectedMainGenre].subgenres.map(
                  (subgenre) => (
                    <button
                      key={subgenre}
                      type="button"
                      onClick={() => setSelectedSubgenre(subgenre)}
                      style={{
                        padding: "30px 20px",
                        borderRadius: "18px",
                        border: "1px solid rgba(245,215,161,0.25)",
                        background: "linear-gradient(135deg,#382319,#211326)",
                        color: "#f5d7a1",
                        fontSize: "18px",
                        fontWeight: "bold",
                        cursor: "pointer",
                        minHeight: "110px"
                      }}
                    >
                      {subgenre}
                    </button>
                  )
                )}
              </div>
            )}

          {/* BOOK GRID */}
          {(searchQuery.trim() ||
            selectedSubgenre ||
            (selectedMainGenre &&
              !GENRE_TAXONOMY[selectedMainGenre]?.hasSubgenres)) && (
            <div style={bookGrid}>
              {displayedBooks.length === 0 ? (
                <h2 style={emptyMessageStyle}>
                  {searchQuery.trim()
                    ? "Sorry! This book isn't currently available in the Public Library."
                    : "No book available in this genre yet."}
                </h2>
              ) : (
                displayedBooks.map((book, index) => (
                  <div key={book.id || index} style={bookCard}>
                    {/* BOOK COVER */}
                    <img
                      src={
                        book.cover_url?.startsWith("http")
                          ? book.cover_url
                          : `https://elysian-pages.onrender.com/${book.cover_url}`
                      }
                      alt={book.title}
                      style={coverStyle}
                    />

                    {/* TITLE */}
                    <h2>{book.title}</h2>

                    {/* AUTHOR */}
                    <p>{book.author}</p>

                    {/* CATEGORY */}
                    <span style={categoryStyle}>
                      {book.subcategory || book.category}
                    </span>

                    {/* ADDITIONAL GENRE TAGS */}
                    {Array.isArray(book.genre_tags) &&
                      book.genre_tags.length > 0 && (
                        <div style={{
                          display: "flex",
                          flexWrap: "wrap",
                          justifyContent: "center",
                          gap: "6px",
                          marginTop: "12px"
                        }}>
                          {book.genre_tags.map((tag, tagIndex) => (
                            <span
                              key={`${tag}-${tagIndex}`}
                              style={{
                                padding: "5px 10px",
                                borderRadius: "15px",
                                background: "rgba(198,160,246,0.15)",
                                color: "#d6c2ff",
                                fontSize: "12px"
                              }}
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}

                    {/* BUTTONS */}
                    <div style={btnContainer}>
                      <button
                        style={readBtn}
                        onClick={() =>
                          navigate("/reader", { state: { book } })
                        }
                      >
                        Read Now
                      </button>

                      <button
                        style={saveBtn}
                        onClick={() => {
                          const existingBooks =
                            JSON.parse(localStorage.getItem("myLibrary")) || [];

                          const alreadyExists = existingBooks.find(
                            (b) => b.title === book.title
                          );

                          if (alreadyExists) {
                            alert("Book already added!");
                            return;
                          }

                          existingBooks.push(book);
                          localStorage.setItem(
                            "myLibrary",
                            JSON.stringify(existingBooks)
                          );

                          alert("Book added to My Library!");
                        }}
                      >
                        Add to Library
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}
      </div>
    );
}
/* ---------------- STYLES ---------------- */

const pageStyle = {
  minHeight: "100vh",
  background:
    "linear-gradient(to bottom, #1a0f05, #2d1b0e)",
  color: "white",
  paddingBottom: "50px",
};
const headerStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  padding: "18px 40px",
};
const logoStyle = {
  color: "#f5d7a1",
};
const backBtn = {
  padding: "10px 18px",
  borderRadius: "10px",
  border: "none",
  background: "#a47148",
  color: "white",
  cursor: "pointer",
};
const searchStyle = {
  width: "100%",
  boxSizing:"border-box",
  padding: "16px 20px",
  borderRadius: "14px",
  border: "1px solid rgba(245,215,161,0.2)",
  outline: "none",
  fontSize: "16px",
  marginBottom: "10px",
};
const bookGrid = {
  display: "grid",
  gridTemplateColumns:"repeat(4, minmax(0, 1fr))",
  gap: "30px",
  padding: "0 40px",
};
const bookCard = {
  background: "rgba(255,255,255,0.05)",
  borderRadius: "20px",
  padding: "20px",
  textAlign: "center",
  border: "1px solid rgba(255,255,255,0.1)",
  backdropFilter: "blur(10px)",
  displey:"flex",
  flexDirection:"column",
  alignItems:"center",
  boxSizing:"border-box",
  height:"100%",
  minWidth:0,
};
const coverStyle = {
  width: "120px",
  height: "170px",
  objectFit: "cover",
  borderRadius: "12px",
  marginBottom: "20px",
};
const categoryStyle = {
  display: "inline-block",
  marginTop: "10px",
  padding: "8px 14px",
  borderRadius: "20px",
  background: "#3d2b1f",
  color: "#f5d7a1",
  fontSize: "14px",
};
const btnContainer = {
  display: "flex",
  gap: "12px",
  justifyContent: "center",
  marginTop: "25px",
};
const readBtn = {
  padding: "12px 18px",
  borderRadius: "12px",
  border: "none",
  background: "#a47148",
  color: "white",
  cursor: "pointer",
  fontWeight: "bold",
};
const saveBtn = {
  padding: "12px 18px",
  borderRadius: "12px",
  border: "1px solid #a47148",
  background: "transparent",
  color: "#f5d7a1",
  cursor: "pointer",
};
const genreSectionStyle={
  padding:"10px 40px 40px",
};
const genreHeadingStyle={
  color:"#f5d7a1",
  fontSize:"28px",
  marginBottom:"8px",
};
const genreDescriptionStyle={
  color:"#d6c2ad",
  fontSize:"15px",
  marginBottom:"25px",
};
const mainGenreCardStyle={
  display:"flex",
  flexDirection:"row",
  alignItems:"center",
  gap:"12px",
  padding:"18px",
  minHeight:"230px",
  height:"230px",
  boxSizing:"border-box",
  textAlign:"left",
  borderRadius:"20px",
  border:"1px solid rgba(245,215,161,0.25)",
  background:"linear-gradient(135deg,#382319,#211326)",
  color:"white",
  cursor:"pointer",
  transition:"all 0.3s ease",
  overflow:"hidden",
};
const genreImageStyle={
  width:"52%",
  height:"190px",
  objectFit:"contain",
  flexShrink:0,
  filter:"drop-shadow(0 0 12px rgba(198,160,246,0.25))",
};
const genreCardContentStyle={
  display:"flex",
  flexDirection:"column",
  justifyContent:"center",
  alignItems:"flex-start",
  gap:"14px",
  flex:1,
  minWigth:0,
};
const mainGenreGridStyle={
  display:"grid",
  gridTemplateColumns:"repeat(auto-fit,minmax(260px,1fr))",
  gap:"24px",
};
const genreCardTitleStyle={
  fontSize:"24px",
  fontWeight:"bold",
  color:"#f5d7a1",
};
const genreCardDescriptionStyle={
  fontSize:"14px",
  lineHeight:"1.6",
  color:"#e0d1c3",
};
const searchContainerStyle={
  padding:"0 40px",
  marginBottom:"15px",
};
const searchInfoStyle={
  color:"#c6a0f6",
  fontSize:"14px",
  marginBottom:"8px",
};
const emptyMessageStyle={
  color:"#f5d7a1",
  textAlign:"center",
  gridColumn:"1/-1",
  padding:"40px 20px",
  fontSize:"18px",
};
export default Library;