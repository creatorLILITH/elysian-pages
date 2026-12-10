import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../supabase";

function AdminDashboard() {
  const navigate=useNavigate();
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [category, setCategory] = useState("");
  const [subcategory, setSubcategory]=useState("");
  const [bookFile, setBookFile] = useState(null);
  const [cover, setCover]=useState(null);
  const [books, setBooks]=useState([]);
  const [approvedTags, setApprovedTags]=useState([]);
  const [selectedTags, setSelectedTags]=useState([]);
  const [tagSearch, setTagSearch]=useState("");
  const [showTagSelector, setShowTagSelector]=useState(false);
  const [activeSection, setActiveSection]=useState("Overview");
  const [editingBookId, setEditingBookId] = useState(null);
  const [editingTags, setEditingTags] = useState([]);
  const [editingTagSearch, setEditingTagSearch] = useState("");
  const handleLogout=async()=>{
    await supabase.auth.signOut();
    localStorage.removeItem("user");
    navigate("/");
  };
  const SUBGENRES={
    "Fiction":["Fantasy","Mystery","Crime Fiction","Thriller & Suspense",
      "Horror","Romance","Science Fiction","Historical Fiction","Adventure",
      "Literary Fiction"
    ],
    "Non-Fiction":["History","Politics & International Relations","Psychology",
      "Philosophy","Self-Development","Biography & Memoir","Economics"
    ]
  };
  const sidebarItems=[
    {name:"Overview", icon:"⌂"},
    {name:"Upload Book", icon:"+"},
    {name:"Manage Books", icon:"▤"},
    {name:"Manage Tags", icon:"◇"}
  ];

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!bookFile) {
      alert("Please select a book file");
      return;
    }
    const formData = new FormData();
    formData.append("title", title);
    formData.append("author", author);
    formData.append("category", category);
    formData.append("subcategory", subcategory);
    formData.append("genre_tags",JSON.stringify(selectedTags));
    formData.append("book", bookFile);
    formData.append("cover",cover);
    try {
      const { data:{ session },error:sessionError}=await supabase.auth.getSession();
      if (sessionError||!session){
        alert("Your session has expired. Please login again.");
        navigate("/");
        return;
      }
      const res=await fetch("https://elysian-pages.onrender.com/upload-book",
        {
          method:"POST",
          headers:{Authorization:`Bearer ${session.access_token}`,
        },
        body:formData,
      }
      );
      const data = await res.json();
      if (res.ok) {
        alert("Book uploaded successfully!");
        setTitle("");
        setAuthor("");
        setCategory("");
        setSubcategory("");
        setSelectedTags([]);
        setBookFile(null);
        setCover(null);
      } else {
        alert(data.error);
      }
    } catch (error) {
      console.log(error);
      alert("Upload failed");
    }
  };
  const fetchBooks=async()=>{
    try{
      const res=await fetch("http://localhost:5000/books");
      const data=await res.json();
      console.log(data);
      setBooks(data);
    }
    catch(error){
      console.log(error);
    }
  };
  const fetchApprovedTags=async()=>{
    try{
      const res=await fetch("http://localhost:5000/genre-tags");
      if(!res.ok){
        throw new Error("Failed to fetch approved genre tags.");
      }
      const data=await res.json();
      if(!Array.isArray(data)){
        throw new Error("Invalid genre tags response.");
      }
      setApprovedTags(data);
      console.log("Approved genre tags:",data);
    }
    catch(error){
      console.error("Genre tags fetch error:",error);
    }
  };
  const handleDelete=async(id)=>{
    try{
      const {data:{session},error:sessionError}=await supabase.auth.getSession();
      if (sessionError||!session){
        alert("Your session has expired. Please login again");
        navigate("/");
        return;
      }
      const res=await fetch(`http://localhost:5000/delete-book/${id}`,
        {
          method:"DELETE",
          headers:{Authorization:`Bearer ${session.access_token}`,},
        });
      const result=await res.json().catch(()=>({}));
      if(!res.ok){
        console.error("Public book deletion failed:",result);
        alert(result.message||result.error||"Failed to delete book.");
        return;
      }
      await fetchBooks();
      alert("Book deleted successfully.");
    }
    catch(error){
      console.error("Public book deletion error:",error);
      alert("Could not contact the server. Please try again.");
    }
  };
  const  handleEditTags=(book)=>{
    setEditingBookId(book.id);
    setEditingTags(Array.isArray(book.genre_tags)?book.genre_tags:[]);
    setEditingTagSearch("");
  };
  const handleSaveTags=async()=>{
    try{
      const{data:{session},error:sessionError}=await supabase.auth.getSession();
      if (sessionError||!session){
        alert("Your session has expired. Please login again.");
        navigate("/");
        return;
      }
      const res=await fetch(`http://localhost:5000/books/${editingBookId}/tags`,
        {method:"PUT",
          headers:{
            "Content-Type":"application/json",
            Authorization:`Bearer ${session.access_token}`,
          },
          body:JSON.stringify({
            genre_tags:editingTags,
          }),
        }
      );
      const result=await res.json();
      if (!res.ok){
        alert(result.error||"Failed to update book tags.");
        return;
      }
      await fetchBooks();
      setEditingBookId(null);
      setEditingTags([]);
      setEditingTagSearch("");
      alert("Book tags updated successfully!");
    }
    catch(error){
      console.error("Update book tag error:", error);
      alert("Could not contact the server. Please try again later.");
    }
  };
  useEffect(()=>{
    fetchBooks();
    fetchApprovedTags();
  },[]);

return (
  <div style={{
    minHeight: "100vh",
    display: "flex",
    background: "#111225",
    color: "#f5e6d3",
    fontFamily: "Georgia, serif"
  }}>

    {/* SIDEBAR */}
    <aside style={{
      width: "245px",
      minHeight: "100vh",
      background: "#19182d",
      borderRight: "1px solid rgba(255,255,255,0.1)",
      padding: "28px 18px",
      boxSizing: "border-box",
      display: "flex",
      flexDirection: "column",
      flexShrink: 0
    }}>

      <h2 style={{
        color: "#d8b4fe",
        fontSize: "27px",
        margin: "0 0 8px",
        letterSpacing: "1px"
      }}>
        Elysian Pages
      </h2>

      <p style={{
        color: "#a78bfa",
        fontSize: "11px",
        letterSpacing: "2px",
        marginBottom: "35px"
      }}>
        ADMIN PANEL
      </p>

      <p style={{
        color: "#8f8ba8",
        fontSize: "11px",
        letterSpacing: "1.5px",
        marginBottom: "12px"
      }}>
        WORKSPACE
      </p>

      {sidebarItems.map((item) => (
        <button
          key={item.name}
          type="button"
          onClick={() => setActiveSection(item.name)}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "13px",
            width: "100%",
            padding: "14px 12px",
            marginBottom: "8px",
            borderRadius: "10px",
            border: "none",
            textAlign: "left",
            cursor: "pointer",
            color: activeSection === item.name
              ? "#f8d49d"
              : "#c4bfd7",
            background: activeSection === item.name
              ? "rgba(139,92,246,0.2)"
              : "transparent",
            fontSize: "14px",
            fontWeight: activeSection === item.name
              ? "bold"
              : "normal",
            borderLeft: activeSection === item.name
              ? "3px solid #b794f6"
              : "3px solid transparent"
          }}
        >
          <span style={{ fontSize: "19px" }}>
            {item.icon}
          </span>
          {item.name}
        </button>
      ))}

      <div style={{ flex: 1 }} />

      <button
        type="button"
        onClick={handleLogout}
        style={{
          width: "100%",
          padding: "13px",
          borderRadius: "10px",
          border: "1px solid rgba(248,211,161,0.3)",
          background: "transparent",
          color: "#f8d49d",
          cursor: "pointer",
          textAlign: "left",
          fontSize: "14px"
        }}
      >
        ↪ Log out
      </button>

    </aside>

    {/* MAIN CONTENT */}
    <main style={{
      flex: 1,
      minWidth: 0,
      padding: "35px",
      boxSizing: "border-box"
    }}>

      {/* HEADER */}
      <header style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: "35px",
        paddingBottom: "20px",
        borderBottom: "1px solid rgba(255,255,255,0.1)"
      }}>
        <div>
          <h1 style={{
            color: "#f8d49d",
            fontSize: "28px",
            margin: 0
          }}>
            {activeSection}
          </h1>

          <p style={{
            color: "#a7a3ba",
            fontSize: "13px",
            marginBottom: 0
          }}>
            Elysian Pages · Library Administration
          </p>
        </div>

        <div style={{
          color: "#d8b4fe",
          fontSize: "13px"
        }}>
          Administrator
        </div>
      </header>

      {/* OVERVIEW */}
      {activeSection === "Overview" && (
        <section>
          <h2 style={{ color: "#f5e6d3" }}>
            Welcome back, Admin!
          </h2>

          <p style={{ color: "#aaa6bf" }}>
            Here's an overview of your library.
          </p>

          <div style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(190px, 1fr))",
            gap: "20px",
            marginTop: "28px"
          }}>

            <div style={statCardStyle}>
              <p style={statLabelStyle}>Total Books</p>
              <h2 style={statNumberStyle}>
                {books.length}
              </h2>
            </div>

            <div style={statCardStyle}>
              <p style={statLabelStyle}>Approved Tags</p>
              <h2 style={statNumberStyle}>
                {approvedTags.length}
              </h2>
            </div>

            <div style={statCardStyle}>
              <p style={statLabelStyle}>Selected Tags</p>
              <h2 style={statNumberStyle}>
                {selectedTags.length}
              </h2>
            </div>

          </div>

          <div style={{
            ...statCardStyle,
            marginTop: "25px"
          }}>
            <h3 style={{ color: "#f8d49d" }}>
              Quick Actions
            </h3>

            <button
              type="button"
              onClick={() => setActiveSection("Upload Book")}
              style={buttonStyle}
            >
              + Upload a New Book
            </button>

            <button
              type="button"
              onClick={() => setActiveSection("Manage Books")}
              style={{
                ...buttonStyle,
                marginTop: "12px"
              }}
            >
              Manage Library
            </button>
          </div>
        </section>
      )}

      {/* UPLOAD BOOK */}
      {activeSection === "Upload Book" && (
        <section style={contentCardStyle}>

          <h2 style={sectionHeadingStyle}>
            Upload a New Book
          </h2>

          <form onSubmit={handleUpload}>

            <input
              type="text"
              placeholder="Book Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              style={inputStyle}
            />

            <input
              type="text"
              placeholder="Author"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              style={inputStyle}
            />

            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setSubcategory("");
              }}
              style={inputStyle}
              required
            >
              <option value="">Select Main Genre</option>
              <option value="Fiction">Fiction</option>
              <option value="Non-Fiction">Non-Fiction</option>
              <option value="Technology, Science and Academics">
                Technology, Science and Academics
              </option>
            </select>

            {category &&
              category !== "Technology, Science and Academics" && (
                <select
                  value={subcategory}
                  onChange={(e) => setSubcategory(e.target.value)}
                  style={inputStyle}
                  required
                >
                  <option value="">Select Subgenre</option>
                  {SUBGENRES[category]?.map((genre) => (
                    <option key={genre} value={genre}>
                      {genre}
                    </option>
                  ))}
                </select>
              )}

            {/* GENRE TAGS */}
            <div style={{
              marginBottom: "22px",
              padding: "16px",
              borderRadius: "12px",
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.1)"
            }}>

              <button
                type="button"
                onClick={() =>
                  setShowTagSelector((prev) => !prev)
                }
                style={{
                  ...labelStyle,
                  width: "100%",
                  background: "transparent",
                  border: "none",
                  textAlign: "left",
                  cursor: "pointer",
                  fontSize: "15px",
                  fontWeight: "bold",
                  color: "#f8d49d"
                }}
              >
                Additional Genre Tags
                {showTagSelector ? "  ▲" : "  ▼"}
              </button>

              {showTagSelector && (
                <>
                  <input
                    type="text"
                    placeholder="Search approved tags...."
                    value={tagSearch}
                    onChange={(e) => setTagSearch(e.target.value)}
                    style={inputStyle}
                  />

                  <p style={{
                    color: "#d6c4a8",
                    fontSize: "13px",
                    marginBottom: "14px"
                  }}>
                    Selected tags: {selectedTags.length}
                  </p>

                  {Array.from(
                    new Set(approvedTags.map((tag) => tag.tag_group))
                  ).map((group) => {
                    const filteredTags = approvedTags.filter((tag) =>
                      tag.tag_group === group &&
                      tag.name.toLowerCase().includes(
                        tagSearch.toLowerCase()
                      )
                    );

                    if (filteredTags.length === 0) return null;

                    return (
                      <div key={group} style={{
                        marginBottom: "16px"
                      }}>
                        <p style={{
                          color: "#f8d49d",
                          fontSize: "14px",
                          fontWeight: "bold",
                          marginBottom: "8px"
                        }}>
                          {group}
                        </p>

                        <div style={{
                          display: "flex",
                          flexWrap: "wrap",
                          gap: "10px"
                        }}>
                          {filteredTags.map((tag) => (
                            <label
                              key={tag.id}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "6px",
                                color: "#f5e6d3",
                                fontSize: "13px",
                                cursor: "pointer",
                                padding: "7px 10px",
                                borderRadius: "8px",
                                background: selectedTags.includes(tag.name)
                                  ? "rgba(164,113,72,0.35)"
                                  : "rgba(255,255,255,0.06)"
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={selectedTags.includes(tag.name)}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedTags((prev) => [
                                      ...prev,
                                      tag.name
                                    ]);
                                  } else {
                                    setSelectedTags((prev) =>
                                      prev.filter(
                                        (name) => name !== tag.name
                                      )
                                    );
                                  }
                                }}
                              />
                              {tag.name}
                            </label>
                          ))}
                        </div>
                      </div>
                    );
                  })}

                  {approvedTags.length === 0 && (
                    <p style={{
                      color: "#d6c4a8",
                      fontSize: "13px"
                    }}>
                      Loading approved tags....
                    </p>
                  )}
                </>
              )}
            </div>

            <p style={labelStyle}>Upload EPUB Book</p>

            <input
              type="file"
              accept=".epub"
              onChange={(e) => setBookFile(e.target.files[0])}
              style={fileInputStyle}
            />

            <p style={labelStyle}>Upload Cover Image</p>

            <input
              type="file"
              accept="image/*"
              onChange={(e) => setCover(e.target.files[0])}
              style={fileInputStyle}
            />

            <button type="submit" style={buttonStyle}>
              Upload Book
            </button>

          </form>
        </section>
      )}
{/* MANAGE BOOKS */}
{activeSection === "Manage Books" && (
  <section style={contentCardStyle}>

    <h2 style={sectionHeadingStyle}>
      Manage Public Library
    </h2>

    <p style={{ color: "#aaa6bf" }}>
      Total books: {books.length}
    </p>

    {books.map((book) => (
      <div
        key={book.id}
        style={{
          marginBottom: "16px",
          padding: "16px",
          background: "rgba(255,255,255,0.05)",
          border: "1px solid rgba(255,255,255,0.08)",
          borderRadius: "12px"
        }}
      >
        <div style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px"
        }}>

          <span style={{
            color: "#f5e6d3",
            fontSize: "14px"
          }}>
            {book.title}
          </span>

          <div style={{
            display: "flex",
            gap: "10px",
            flexWrap: "wrap"
          }}>

            <button
              type="button"
              onClick={() => handleEditTags(book)}
              style={{
                padding: "9px 14px",
                background: "rgba(167,139,250,0.15)",
                border: "1px solid rgba(167,139,250,0.4)",
                borderRadius: "8px",
                color: "#d8b4fe",
                cursor: "pointer"
              }}
            >
              ◇ Modify Tags
            </button>

            <button
              type="button"
              onClick={() => handleDelete(book.id)}
              style={{
                padding: "9px 14px",
                background: "rgba(220,70,90,0.15)",
                border: "1px solid rgba(220,70,90,0.4)",
                borderRadius: "8px",
                color: "#ff9da9",
                cursor: "pointer"
              }}
            >
              Delete
            </button>

          </div>
        </div>

        {editingBookId === book.id && (
          <div style={{
            marginTop: "18px",
            padding: "18px",
            borderRadius: "10px",
            background: "rgba(25,24,45,0.8)",
            border: "1px solid rgba(167,139,250,0.25)"
          }}>

            <h3 style={{ color: "#f8d49d" }}>
              Modify Tags
            </h3>

            <p style={{
              color: "#aaa6bf",
              fontSize: "13px"
            }}>
              Editing tags for: {book.title}
            </p>

            <input
              type="text"
              placeholder="Search approved tags..."
              value={editingTagSearch}
              onChange={(e) =>
                setEditingTagSearch(e.target.value)
              }
              style={inputStyle}
            />

            <p style={{
              color: "#d6c4a8",
              fontSize: "13px"
            }}>
              Selected tags: {editingTags.length}
            </p>

            {Array.from(
              new Set(approvedTags.map((tag) => tag.tag_group))
            ).map((group) => {

              const filteredTags = approvedTags.filter(
                (tag) =>
                  tag.tag_group === group &&
                  tag.name.toLowerCase().includes(
                    editingTagSearch.toLowerCase()
                  )
              );

              if (filteredTags.length === 0) return null;

              return (
                <div
                  key={group}
                  style={{ marginBottom: "16px" }}
                >

                  <p style={{
                    color: "#f8d49d",
                    fontSize: "14px",
                    fontWeight: "bold"
                  }}>
                    {group}
                  </p>

                  <div style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "10px"
                  }}>

                    {filteredTags.map((tag) => (
                      <label
                        key={tag.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                          color: "#f5e6d3",
                          fontSize: "13px",
                          cursor: "pointer",
                          padding: "7px 10px",
                          borderRadius: "8px",
                          background: editingTags.includes(tag.name)
                            ? "rgba(164,113,72,0.35)"
                            : "rgba(255,255,255,0.06)"
                        }}
                      >

                        <input
                          type="checkbox"
                          checked={editingTags.includes(tag.name)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setEditingTags((prev) => [
                                ...prev,
                                tag.name
                              ]);
                            } else {
                              setEditingTags((prev) =>
                                prev.filter(
                                  (name) => name !== tag.name
                                )
                              );
                            }
                          }}
                        />

                        {tag.name}

                      </label>
                    ))}

                  </div>
                </div>
              );
            })}

            <div style={{
              display: "flex",
              gap: "10px",
              marginTop: "20px",
              flexWrap: "wrap"
            }}>

              <button
                type="button"
                onClick={handleSaveTags}
                style={buttonStyle}
              >
                Save Changes
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingBookId(null);
                  setEditingTags([]);
                  setEditingTagSearch("");
                }}
                style={{
                  padding: "12px 18px",
                  borderRadius: "10px",
                  border: "1px solid rgba(255,255,255,0.2)",
                  background: "transparent",
                  color: "#c4bfd7",
                  cursor: "pointer"
                }}
              >
                Cancel
              </button>

            </div>

          </div>
        )}

      </div>
    ))}

  </section>
)}


      {/* MANAGE TAGS */}
      {activeSection === "Manage Tags" && (
        <section style={contentCardStyle}>
          <h2 style={sectionHeadingStyle}>
            Manage Genre Tags
          </h2>

          <p style={{ color: "#aaa6bf" }}>
            Your approved tag catalogue currently contains{" "}
            {approvedTags.length} tags.
          </p>

          <p style={{ color: "#c4bfd7" }}>
            Tag creation and management tools will be added in a
            later step.
          </p>
        </section>
      )}

    </main>
  </div>
);
}
const contentCardStyle={
  background:"rgba(255,255,255,0.04)",
  border:"1px solid rgba(255,255,255,0.1)",
  borderRadius:"16px",
  padding:"28px",
  maxWidth:"950px"
};
const sectionHeadingStyle={
  color:"#f8d49d",
  marginTop:0,
  marginBottom:"25px"
};
const statCardStyle={
  background:"rgba(255,255,255,0.05)",
  border:"1px solid rgba(255,255,255,0.1)",
  borderRadius:"14px",
  padding:"22px",
};
const statLabelStyle={
  color:"#aaa6bf",
  fontSize:"13px",
  margin:0
};
const statNumberStyle={
  color:"#d8b4fe",
  fontSize:"30px",
  marginBottom:0
};
const pageStyle = {
  minHeight: "100vh",
  background:
    "linear-gradient(to bottom right, #0f172a, #1e293b)",
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
  padding: "30px",
};
const cardStyle = {
  width: "420px",
  background: "rgba(255,255,255,0.08)",
  backdropFilter: "blur(10px)",
  borderRadius: "24px",
  padding: "40px",
  border: "1px solid rgba(255,255,255,0.1)",
};
const titleStyle = {
  color: "#f8d49d",
  marginBottom: "30px",
  textAlign: "center",
};
const inputStyle = {
  width: "100%",
  padding: "14px",
  marginBottom: "18px",
  borderRadius: "12px",
  border: "none",
  outline: "none",
  fontSize: "16px",
  boxSizing:"border-box",
};
const fileInputStyle = {
  color: "white",
  marginBottom: "20px",
};
const buttonStyle = {
  width: "100%",
  padding: "14px",
  borderRadius: "12px",
  border: "none",
  background: "#a47148",
  color: "white",
  fontSize: "16px",
  fontWeight: "bold",
  cursor: "pointer",
};
const labelStyle={
  color:"#f5d7a1",
  marginBottom:"8px",
  marginTop:"12px",
  fontSize:"14px",
};
const logoutButtonStyle={
  display:"block",
  margin:"0 auto 25px",
  padding:"10px 24px",
  border:"1px solid #a47148",
  borderRadius:"14px",
  background:"transparent",
  color:"#f8e7c7",
  cursor:"pointer",
  fontFamily:"Georgia, serif",
};

export default AdminDashboard;