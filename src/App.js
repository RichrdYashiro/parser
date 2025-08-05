// src/App.js
import React, { useState, useCallback, useEffect } from "react";
import "./App.css"; // Подключаем наш CSS

const getLocalCssSelector = (el) => {
  if (!el || el.nodeType !== Node.ELEMENT_NODE) return "";
  if (el.id) return `#${el.id}`;
  let selector = el.tagName.toLowerCase();
  if (el.className) selector += `.${Array.from(el.classList).join(".")}`;
  let siblingCountOfSameTag = 0;
  let indexInSameTag = 0;
  let tempEl = el.parentNode?.firstElementChild;
  while (tempEl) {
    if (tempEl.tagName === el.tagName) {
      siblingCountOfSameTag++;
      if (tempEl === el) indexInSameTag = siblingCountOfSameTag;
    }
    tempEl = tempEl.nextElementSibling;
  }
  if (siblingCountOfSameTag > 1) {
    const parent = el.parentNode;
    if (parent) {
      try {
        const testElements = parent.querySelectorAll(selector);
        if (testElements.length > 1) {
          selector += `:nth-of-type(${indexInSameTag})`;
        }
      } catch (e) {
        console.warn("Ошибка при проверке уникальности селектора:", e);
      }
    } else {
      selector += `:nth-of-type(${indexInSameTag})`;
    }
  }
  return selector;
};

const App = () => {
  const [htmlContent, setHtmlContent] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [parentSelector, setParentSelector] = useState("");
  const [nameSelector, setNameSelector] = useState("");
  const [linkSelector, setLinkSelector] = useState("");
  const [imageSelector, setImageSelector] = useState("");
  const [descriptionSelector, setDescriptionSelector] = useState("");
  const [parsedData, setParsedData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showSelectorModal, setShowSelectorModal] = useState(false);
  const [currentClickedSelector, setCurrentClickedSelector] = useState("");
  const [highlightedElement, setHighlightedElement] = useState(null);

  useEffect(() => {
    return () => {
      if (highlightedElement) highlightedElement.style.outline = "";
    };
  }, [highlightedElement]);

  const handlePreviewClick = useCallback(
    (event) => {
      event.preventDefault();
      event.stopPropagation();
      const clickedElement = event.target;
      if (clickedElement.id === "html-preview-content-inner") return;
      if (highlightedElement) highlightedElement.style.outline = "";
      clickedElement.style.outline = "2px solid #4f46e5";
      setHighlightedElement(clickedElement);
      const selector = getLocalCssSelector(clickedElement);
      setCurrentClickedSelector(selector);
      setShowSelectorModal(true);
      setError("");
    },
    [highlightedElement]
  );

  const handleParse = useCallback(() => {
    setLoading(true);
    setError("");
    setParsedData([]);
    if (!htmlContent.trim()) {
      setError("Пожалуйста, вставьте HTML-содержимое для парсинга.");
      setLoading(false);
      return;
    }
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlContent, "text/html");
      const extractedItems = [];
      let itemContainers;

      if (parentSelector) {
        itemContainers = doc.querySelectorAll(parentSelector);
      } else {
        itemContainers = doc.querySelectorAll(nameSelector || "body");
        if (!nameSelector) {
          console.warn(
            "Предупреждение: Не указан селектор названия и родительский селектор. Парсинг будет менее точным."
          );
        }
      }

      if (itemContainers.length === 0) {
        setError(
          `Не найдено элементов по селектору "${
            parentSelector || nameSelector || "body"
          }". Проверьте правильность селектора.`
        );
        setLoading(false);
        return;
      }

      itemContainers.forEach((containerEl, index) => {
        let name = "",
          link = "",
          imageUrl = "",
          description = "";
        let nameEl, linkEl, imageEl, descriptionEl;

        if (parentSelector) {
          if (nameSelector) nameEl = containerEl.querySelector(nameSelector);
          if (linkSelector) linkEl = containerEl.querySelector(linkSelector);
          if (imageSelector) imageEl = containerEl.querySelector(imageSelector);
          if (descriptionSelector)
            descriptionEl = containerEl.querySelector(descriptionSelector);
        } else {
          if (nameSelector) nameEl = doc.querySelectorAll(nameSelector)[index];
          if (linkSelector) linkEl = doc.querySelectorAll(linkSelector)[index];
          if (imageSelector)
            imageEl = doc.querySelectorAll(imageSelector)[index];
          if (descriptionSelector)
            descriptionEl = doc.querySelectorAll(descriptionSelector)[index];
        }

        if (nameEl) name = nameEl.textContent.trim();
        if (linkEl) link = linkEl.getAttribute("href") || "";
        if (imageEl) imageUrl = imageEl.getAttribute("src") || "";
        if (descriptionEl) description = descriptionEl.textContent.trim();

        if (name || link || imageUrl || description) {
          extractedItems.push({
            name,
            link,
            imageUrl,
            description,
            summarizing: false,
            summary: "",
            summaryError: "",
          });
        }
      });

      if (extractedItems.length === 0 && itemContainers.length > 0) {
        setError(
          "Элементы-контейнеры найдены, но не удалось извлечь данные по внутренним селекторам. Убедитесь, что эти селекторы верны."
        );
      } else if (extractedItems.length === 0 && itemContainers.length === 0) {
        setError(
          "Не найдено элементов по указанным селекторам. Проверьте селекторы."
        );
      } else {
        setParsedData(extractedItems);
      }
    } catch (e) {
      setError(`Ошибка при парсинге HTML: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }, [
    htmlContent,
    parentSelector,
    nameSelector,
    linkSelector,
    imageSelector,
    descriptionSelector,
  ]);

  const handleSummarize = useCallback(async (itemIndex, descriptionText) => {
    if (!descriptionText) {
      setParsedData((prev) =>
        prev.map((item, idx) =>
          idx === itemIndex
            ? {
                ...item,
                summaryError: "Нет текста для суммирования.",
                summarizing: false,
              }
            : item
        )
      );
      return;
    }
    setParsedData((prev) =>
      prev.map((item, idx) =>
        idx === itemIndex
          ? { ...item, summarizing: true, summaryError: "", summary: "" }
          : item
      )
    );
    try {
      const prompt = `Summarize the following text concisely: ${descriptionText}`;
      const payload = {
        contents: [{ role: "user", parts: [{ text: prompt }] }],
      };

      const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-05-20:generateContent?key=${apiKey}`;
      const response = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error(`API Error: ${response.status}`);
      const result = await response.json();
      const summaryText = result.candidates?.[0]?.content?.parts?.[0]?.text;
      if (summaryText) {
        setParsedData((prev) =>
          prev.map((item, idx) =>
            idx === itemIndex
              ? { ...item, summary: summaryText, summarizing: false }
              : item
          )
        );
      } else {
        throw new Error("Не удалось получить резюме.");
      }
    } catch (e) {
      setParsedData((prev) =>
        prev.map((item, idx) =>
          idx === itemIndex
            ? { ...item, summaryError: e.message, summarizing: false }
            : item
        )
      );
    }
  }, []);

  const handleExportJson = useCallback(() => {
    if (parsedData.length === 0) {
      setError("Нет данных для экспорта в JSON.");
      return;
    }
    const blob = new Blob([JSON.stringify(parsedData, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "parsed_data.json";
    a.click();
    URL.revokeObjectURL(url);
  }, [parsedData]);

  const handleExportCsv = useCallback(() => {
    if (parsedData.length === 0) {
      setError("Нет данных для экспорта в CSV.");
      return;
    }
    const headers = ["Название", "Ссылка", "Изображение", "Описание", "Резюме"];
    const rows = parsedData.map((item) => [
      `"${(item.name || "").replace(/"/g, '""')}"`,
      `"${(item.link || "").replace(/"/g, '""')}"`,
      `"${(item.imageUrl || "").replace(/"/g, '""')}"`,
      `"${(item.description || "").replace(/"/g, '""')}"`,
      `"${(item.summary || "").replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "parsed_data.csv";
    a.click();
    URL.revokeObjectURL(url);
  }, [parsedData]);

  const SelectorModal = () => {
    if (!showSelectorModal) return null;

    const handleAssign = (type) => {
      if (type === "parent") setParentSelector(currentClickedSelector);
      else if (type === "name") setNameSelector(currentClickedSelector);
      else if (type === "link") setLinkSelector(currentClickedSelector);
      else if (type === "image") setImageSelector(currentClickedSelector);
      else if (type === "description")
        setDescriptionSelector(currentClickedSelector);
      setShowSelectorModal(false);
      if (highlightedElement) {
        highlightedElement.style.outline = "";
        setHighlightedElement(null);
      }
    };

    return (
      <div className="modal-overlay">
        <div className="modal-content">
          <h3 className="modal-title">Назначить селектор</h3>
          <div className="modal-selector">{currentClickedSelector}</div>
          <div className="modal-buttons">
            <button
              onClick={() => handleAssign("parent")}
              className="modal-btn modal-parent"
            >
              Родительский элемент
            </button>
            <button
              onClick={() => handleAssign("name")}
              className="modal-btn modal-name"
            >
              Название
            </button>
            <button
              onClick={() => handleAssign("link")}
              className="modal-btn modal-link"
            >
              Ссылка
            </button>
            <button
              onClick={() => handleAssign("image")}
              className="modal-btn modal-image"
            >
              Изображение
            </button>
            <button
              onClick={() => handleAssign("description")}
              className="modal-btn modal-description"
            >
              Описание
            </button>
            <button
              onClick={() => setShowSelectorModal(false)}
              className="modal-btn modal-cancel"
            >
              Отмена
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="app-container">
      <div className="main-card">
        <h1 className="main-title">WebScraper Pro</h1>
        <p className="subtitle">Интеллектуальный парсер с AI-подсказками</p>

        {!apiKey && (
          <div className="error-alert">
            <strong> Внимание:</strong> Не указан API-ключ Gemini. Суммирование
            недоступно.
          </div>
        )}

        <div className="alert">
          <strong>Важно:</strong> Вставьте HTML-код вручную. Для реального
          парсинга сайтов используйте серверный прокси.
        </div>

        <div className="input-group">
          <label>Вставьте HTML-код</label>
          <textarea
            placeholder="<!-- Вставьте HTML здесь... -->"
            value={htmlContent}
            onChange={(e) => setHtmlContent(e.target.value)}
          />
        </div>

        {htmlContent.trim() && (
          <div className="preview-container">
            <h2 className="preview-title">Предпросмотр</h2>
            <div
              id="html-preview-content-inner"
              dangerouslySetInnerHTML={{ __html: htmlContent }}
              onClick={handlePreviewClick}
            />
            <p>
              <strong>Кликните на элемент</strong> — получите селектор.
            </p>
          </div>
        )}

        <div className="selectors-grid">
          {[
            {
              state: parentSelector,
              setState: setParentSelector,
              label: "Родитель",
              placeholder: ".product-list",
              optional: true,
            },
            {
              state: nameSelector,
              setState: setNameSelector,
              label: "Название",
              placeholder: "h3.title",
            },
            {
              state: linkSelector,
              setState: setLinkSelector,
              label: "Ссылка",
              placeholder: "a[href]",
            },
            {
              state: imageSelector,
              setState: setImageSelector,
              label: "Изображение",
              placeholder: "img.thumb",
            },
            {
              state: descriptionSelector,
              setState: setDescriptionSelector,
              label: "Описание",
              placeholder: "p.desc",
              optional: true,
            },
          ].map(({ state, setState, label, placeholder, optional }) => (
            <div key={label} className="input-group">
              <label>{label}:</label>
              <input
                type="text"
                placeholder={placeholder}
                value={state}
                onChange={(e) => setState(e.target.value)}
              />
              {optional && <p>Опционально</p>}
            </div>
          ))}
        </div>

        <button
          onClick={handleParse}
          disabled={loading || !htmlContent}
          className="parse-button"
        >
          {loading ? (
            <span>
              <span className="spinner"></span> Обработка...
            </span>
          ) : (
            "🚀 Начать парсинг"
          )}
        </button>

        {loading && <div className="loading-text">Поиск данных...</div>}
        {error && (
          <div className="error">
            <strong>Ошибка:</strong> {error}
          </div>
        )}

        {parsedData.length > 0 && (
          <div>
            <h2 className="results-title">Результаты</h2>
            <div className="results-grid">
              {parsedData.map((item, index) => (
                <div key={index} className="result-card">
                  {item.imageUrl && (
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      onError={(e) =>
                        (e.target.src =
                          "https://placehold.co/400x200/cccccc/333333?text=No+Image")
                      }
                    />
                  )}
                  <div className="result-card-content">
                    {item.name && <h3>{item.name}</h3>}
                    {item.link && (
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {item.link}
                      </a>
                    )}
                    {item.description && (
                      <p className="line-clamp-3">{item.description}</p>
                    )}
                    {item.description && (
                      <button
                        onClick={() => handleSummarize(index, item.description)}
                        disabled={item.summarizing}
                        className="summarize-btn"
                      >
                        {item.summarizing ? "🧠 Суммирую..." : "✨ Суммировать"}
                      </button>
                    )}
                    {item.summary && (
                      <div className="summary-box">
                        <strong>Резюме:</strong>
                        <p>{item.summary}</p>
                      </div>
                    )}
                    {item.summaryError && (
                      <div className="summary-error">
                        <strong>Ошибка:</strong>
                        <p>{item.summaryError}</p>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="export-buttons">
              <button
                onClick={handleExportJson}
                className="export-btn export-json"
              >
                📥 Экспорт JSON
              </button>
              <button
                onClick={handleExportCsv}
                className="export-btn export-csv"
              >
                📊 Экспорт CSV
              </button>
            </div>
          </div>
        )}
      </div>
      <SelectorModal />
    </div>
  );
};

export default App;
