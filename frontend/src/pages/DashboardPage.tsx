import React, { useEffect, useState } from "react";
import type { AuthState } from "../context/AuthContext";
import { apiFetch } from "../api/client";

interface Props {
  auth: AuthState;
  onLogout: () => void;
}

type FileItem = {
  id: number;
  filename: string;
  status: string;
  size?: number;
};

type TextSearchResult = {
  file_id: number;
  filename: string;
  status: string;
  size?: number;
  match_count: number;
};

type QaSource = {
  file_id: number;
  filename: string;
  snippet: string;
};

type QaResponse = {
  answer: string;
  sources: QaSource[];
};

export const DashboardPage: React.FC<Props> = ({ auth, onLogout }) => {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [selectedFileId, setSelectedFileId] = useState<number | null>(null);
  const [presignError, setPresignError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [textResults, setTextResults] = useState<TextSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [qaSources, setQaSources] = useState<QaSource[]>([]);
  const [isAsking, setIsAsking] = useState(false);

  const token = auth.token;

  const fetchFiles = async () => {
    const data = await apiFetch<FileItem[]>("/files/list", { token });
    setFiles(data);
  };


  useEffect(() => {
    fetchFiles().catch((err) => {
      console.error("Failed to fetch files", err);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !token) return;

    setIsUploading(true);
    setPresignError(null);

    try {
      const presign = await apiFetch<{
        id: number;
        upload_url: string;
        s3_key: string;
      }>(`/files/presign-upload?filename=${encodeURIComponent(file.name)}&mime_type=${encodeURIComponent(
        file.type || "application/octet-stream",
      )}&size=${file.size}`, {
        method: "POST",
        token,
      });

      const { upload_url, id: file_id } = presign;

      const uploadResp = await fetch(upload_url, {
        method: "PUT",
        body: file,
        headers: {
          "Content-Type": file.type || "application/octet-stream",
        },
      });

      if (!uploadResp.ok) {
        throw new Error(`Upload failed with status ${uploadResp.status}`);
      }

      await apiFetch<{ status: string }>(`/files/process/${file_id}`, {
        method: "POST",
        token,
      });

      await fetchFiles();
      setSelectedFileId(file_id);
    } catch (err) {
      console.error(err);
      setPresignError(err instanceof Error ? err.message : "Failed to upload file");
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  };

  const handleDelete = async (fileId: number) => {
    if (!token) return;
    if (!window.confirm("Are you sure you want to delete this file?")) return;

    await apiFetch<void>(`/files/${fileId}`, {
      method: "DELETE",
      token,
    });
    await fetchFiles();
    if (selectedFileId === fileId) {
      setSelectedFileId(null);
    }
  };

  const handleTextSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim() || !token) return;

    setIsSearching(true);
    try {
      const results = await apiFetch<TextSearchResult[]>(`/search/text?q=${encodeURIComponent(searchQuery)}`, {
        token,
      });
      setTextResults(results);
    } catch (err) {
      console.error(err);
    } finally {
      setIsSearching(false);
    }
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || !token) return;

    setIsAsking(true);
    setAnswer(null);
    setQaSources([]);

    try {
      const data = await apiFetch<QaResponse>("/qa/query", {
        method: "POST",
        token,
        body: JSON.stringify({ question, top_k: 5 }),
      });
      setAnswer(data.answer);
      setQaSources(data.sources);
    } catch (err) {
      console.error(err);
    } finally {
      setIsAsking(false);
    }
  };

  const prettySize = (size?: number) => {
    if (!size) return "-";
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / 1024 / 1024).toFixed(1)} MB`;
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "radial-gradient(circle at top, #1d4ed8 0, #020617 55%)",
        padding: "1.5rem",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          maxWidth: 1200,
          margin: "0 auto",
          backgroundColor: "#ffffff",
          borderRadius: 20,
          boxShadow: "0 20px 40px rgba(15, 23, 42, 0.15)",
          padding: "1.5rem 1.75rem 2rem",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          gap: "1.5rem",
        }}
      >
        <header
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "1rem",
          }}
        >
          <div>
            <h1
              style={{
                margin: 0,
                fontSize: 22,
                fontWeight: 700,
                color: "#0f172a",
              }}
            >
              RAG Workspace
            </h1>
            <p
              style={{
                margin: "0.25rem 0 0",
                fontSize: 13,
                color: "#6b7280",
              }}
            >
              Upload documents, search within them, and ask questions powered by your own data.
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "0.55rem 0.9rem",
                borderRadius: 999,
                border: "1px dashed rgba(148,163,184,0.8)",
                cursor: isUploading ? "default" : "pointer",
                backgroundColor: "#f9fafb",
                fontSize: 13,
                fontWeight: 500,
              }}
            >
              <span>＋ Upload file</span>
              <input
                type="file"
                onChange={handleUpload}
                disabled={isUploading}
                style={{ display: "none" }}
                accept=".pdf,.txt,.doc,.docx"
              />
            </label>
            <button
              type="button"
              onClick={onLogout}
              style={{
                padding: "0.5rem 0.85rem",
                borderRadius: 999,
                border: "none",
                backgroundColor: "#0f172a",
                color: "#f9fafb",
                fontSize: 13,
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              Log out
            </button>
          </div>
        </header>

        {presignError && (
          <div
            style={{
              padding: "0.65rem 0.8rem",
              borderRadius: 12,
              backgroundColor: "#fef2f2",
              border: "1px solid #fecaca",
              fontSize: 13,
              color: "#b91c1c",
            }}
          >
            {presignError}
          </div>
        )}

        <main
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 2.2fr) minmax(0, 2.5fr)",
            gap: "1.5rem",
          }}
        >
          {/* Left column: files + text search */}
          <section
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "1.25rem",
            }}
          >
            <div
              style={{
                borderRadius: 16,
                border: "1px solid #e5e7eb",
                padding: "0.9rem 1rem",
                boxSizing: "border-box",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "0.75rem",
                  marginBottom: "0.5rem",
                }}
              >
                <h2
                  style={{
                    margin: 0,
                    fontSize: 14,
                    fontWeight: 600,
                    color: "#111827",
                  }}
                >
                  Files
                </h2>
                <span style={{ fontSize: 12, color: "#6b7280" }}>{files.length} uploaded</span>
              </div>
              <div
                style={{
                  maxHeight: 220,
                  overflow: "auto",
                  borderRadius: 12,
                  border: "1px solid #e5e7eb",
                  padding: "0.25rem 0.25rem 0.25rem 0",
                }}
              >
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: 13,
                  }}
                >
                  <thead>
                    <tr style={{ backgroundColor: "#f9fafb" }}>
                      <th style={{ textAlign: "left", padding: "0.45rem 0.75rem" }}>Name</th>
                      <th style={{ textAlign: "left", padding: "0.45rem 0.75rem" }}>Status</th>
                      <th style={{ textAlign: "right", padding: "0.45rem 0.75rem" }}>Size</th>
                      <th style={{ width: 1 }} />
                    </tr>
                  </thead>
                  <tbody>
                    {files.map((f) => (
                      <tr
                        key={f.id}
                        style={{
                          backgroundColor:
                            selectedFileId === f.id ? "#eff6ff" : "transparent",
                        }}
                      >
                        <td
                          style={{
                            padding: "0.45rem 0.75rem",
                            whiteSpace: "nowrap",
                            textOverflow: "ellipsis",
                            overflow: "hidden",
                            maxWidth: 220,
                          }}
                        >
                          {f.filename}
                        </td>
                        <td style={{ padding: "0.45rem 0.75rem", fontSize: 12 }}>
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              padding: "0.2rem 0.55rem",
                              borderRadius: 999,
                              backgroundColor:
                                f.status === "ready"
                                  ? "rgba(22, 163, 74, 0.08)"
                                  : f.status === "processing"
                                  ? "rgba(59, 130, 246, 0.08)"
                                  : "rgba(220, 38, 38, 0.08)",
                              color:
                                f.status === "ready"
                                  ? "#166534"
                                  : f.status === "processing"
                                  ? "#1d4ed8"
                                  : "#b91c1c",
                            }}
                          >
                            <span
                              style={{
                                width: 6,
                                height: 6,
                                borderRadius: 999,
                                backgroundColor:
                                  f.status === "ready"
                                    ? "#22c55e"
                                    : f.status === "processing"
                                    ? "#3b82f6"
                                    : "#ef4444",
                              }}
                            />
                            {f.status}
                          </span>
                        </td>
                        <td
                          style={{
                            padding: "0.45rem 0.75rem",
                            textAlign: "right",
                            color: "#4b5563",
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {prettySize(f.size)}
                        </td>
                        <td style={{ padding: "0.35rem 0.35rem 0.35rem 0" }}>
                          <button
                            type="button"
                            onClick={() => handleDelete(f.id)}
                            style={{
                              border: "none",
                              borderRadius: 999,
                              padding: "0.25rem 0.5rem",
                              fontSize: 12,
                              backgroundColor: "#fee2e2",
                              color: "#b91c1c",
                              cursor: "pointer",
                            }}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                    {files.length === 0 && (
                      <tr>
                        <td
                          colSpan={4}
                          style={{
                            padding: "0.7rem 0.75rem",
                            fontSize: 13,
                            color: "#9ca3af",
                          }}
                        >
                          No files uploaded yet. Use the “Upload file” button above.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div
              style={{
                borderRadius: 16,
                border: "1px solid #e5e7eb",
                padding: "0.9rem 1rem 0.85rem",
              }}
            >
              <form
                onSubmit={handleTextSearch}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.6rem",
                  marginBottom: "0.7rem",
                }}
              >
                <input
                  type="text"
                  placeholder="Search within your documents..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    flex: 1,
                    padding: "0.5rem 0.7rem",
                    borderRadius: 999,
                    border: "1px solid #d1d5db",
                    fontSize: 13,
                  }}
                />
                <button
                  type="submit"
                  disabled={isSearching || !searchQuery.trim()}
                  style={{
                    padding: "0.5rem 0.9rem",
                    borderRadius: 999,
                    border: "none",
                    backgroundColor: "#111827",
                    color: "#f9fafb",
                    fontSize: 13,
                    fontWeight: 500,
                    cursor: isSearching || !searchQuery.trim() ? "default" : "pointer",
                    opacity: isSearching || !searchQuery.trim() ? 0.6 : 1,
                  }}
                >
                  {isSearching ? "Searching..." : "Search"}
                </button>
              </form>

              <ul
                style={{
                  margin: 0,
                  padding: 0,
                  listStyle: "none",
                  maxHeight: 170,
                  overflow: "auto",
                }}
              >
                {textResults.map((r) => (
                  <li
                    key={`${r.file_id}-${r.filename}`}
                    style={{
                      padding: "0.3rem 0",
                      borderBottom: "1px solid #f3f4f6",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "0.75rem",
                      fontSize: 13,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 500 }}>{r.filename}</div>
                      <div style={{ fontSize: 12, color: "#6b7280" }}>
                        {r.match_count} matching chunk{r.match_count === 1 ? "" : "s"}
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: 11,
                        padding: "0.15rem 0.5rem",
                        borderRadius: 999,
                        backgroundColor: "#eef2ff",
                        color: "#3730a3",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {prettySize(r.size)}
                    </span>
                  </li>
                ))}
                {textResults.length === 0 && (
                  <li style={{ color: "#9ca3af", fontSize: 13, padding: "0.25rem 0" }}>
                    No results yet. Try searching for something.
                  </li>
                )}
              </ul>
            </div>
          </section>

          {/* Right column: Q&A */}
          <section
            style={{
              borderRadius: 16,
              border: "1px solid #e5e7eb",
              padding: "0.9rem 1rem",
              display: "flex",
              flexDirection: "column",
              gap: "0.75rem",
            }}
          >
            <h2
              style={{
                margin: 0,
                fontSize: 14,
                fontWeight: 600,
                color: "#111827",
              }}
            >
              Ask a question
            </h2>
            <form
              onSubmit={handleAsk}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "0.5rem",
              }}
            >
              <textarea
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                rows={3}
                placeholder="e.g. Summarize the main points from my latest PDF uploads"
                style={{
                  resize: "vertical",
                  minHeight: 80,
                  maxHeight: 160,
                  padding: "0.6rem 0.7rem",
                  borderRadius: 12,
                  border: "1px solid #d1d5db",
                  fontSize: 13,
                }}
              />
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "0.75rem",
                }}
              >
                <small style={{ fontSize: 11, color: "#6b7280" }}>
                  The assistant will only use information from your uploaded files.
                </small>
                <button
                  type="submit"
                  disabled={isAsking || !question.trim()}
                  style={{
                    padding: "0.5rem 0.9rem",
                    borderRadius: 999,
                    border: "none",
                    background:
                      "linear-gradient(135deg, rgba(56, 189, 248, 1), rgba(129, 140, 248, 1))",
                    color: "#f9fafb",
                    fontSize: 13,
                    fontWeight: 500,
                    cursor: isAsking || !question.trim() ? "default" : "pointer",
                    opacity: isAsking || !question.trim() ? 0.6 : 1,
                  }}
                >
                  {isAsking ? "Thinking..." : "Ask"}
                </button>
              </div>
            </form>

            <div
              style={{
                marginTop: "0.5rem",
                borderRadius: 12,
                backgroundColor: "#f9fafb",
                border: "1px solid #e5e7eb",
                padding: "0.75rem 0.85rem",
                minHeight: 140,
                boxSizing: "border-box",
              }}
            >
              {answer ? (
                <>
                  <div
                    style={{
                      fontSize: 13,
                      color: "#111827",
                      whiteSpace: "pre-wrap",
                      lineHeight: 1.55,
                    }}
                  >
                    {answer}
                  </div>
                  {qaSources.length > 0 && (
                    <div
                      style={{
                        marginTop: "0.75rem",
                        paddingTop: "0.5rem",
                        borderTop: "1px dashed #e5e7eb",
                      }}
                    >
                      <div
                        style={{
                          fontSize: 11,
                          textTransform: "uppercase",
                          letterSpacing: 0.06,
                          color: "#6b7280",
                          marginBottom: "0.3rem",
                        }}
                      >
                        Sources
                      </div>
                      <ul
                        style={{
                          margin: 0,
                          paddingLeft: "1.1rem",
                          fontSize: 12,
                          color: "#4b5563",
                        }}
                      >
                        {qaSources.map((s, idx) => (
                          <li key={`${s.file_id}-${idx}`}>
                            <strong>{s.filename}</strong>:{" "}
                            <span>{s.snippet.length > 160 ? `${s.snippet.slice(0, 160)}…` : s.snippet}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              ) : (
                <div
                  style={{
                    fontSize: 13,
                    color: "#9ca3af",
                  }}
                >
                  Ask a question about the content of your files and the answer will appear here.
                </div>
              )}
            </div>
          </section>
        </main>
      </div>
    </div>
  );
};
