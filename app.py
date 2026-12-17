import os
import numpy as np
import pandas as pd
from flask import Flask, jsonify, render_template, request
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import GaussianNB
from sklearn.neighbors import KNeighborsClassifier
from sklearn.preprocessing import LabelEncoder, OneHotEncoder, StandardScaler

app = Flask(__name__)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_PATH = os.path.join(BASE_DIR, "loan_approval_data.csv")

OHE_COLS = [
    "Employment_Status",
    "Marital_Status",
    "Loan_Purpose",
    "Property_Area",
    "Gender",
    "Employer_Category",
]

RADAR_BOUNDS = {
    "Credit_Score": (550.0, 799.0, False),
    "Applicant_Income": (2009.0, 19988.0, False),
    "DTI_Ratio": (0.1, 0.6, True),
    "Savings": (65.0, 19996.0, False),
    "Collateral_Value": (36.0, 49954.0, False),
    "Loan_Amount": (1015.0, 39995.0, True),
}


def load_and_train():
    raw_df = pd.read_csv(DATA_PATH)
    df_clean = raw_df.copy()

    cat_cols = df_clean.select_dtypes(include=["object"]).columns
    num_cols = df_clean.select_dtypes(include=["number"]).columns

    df_clean[num_cols] = SimpleImputer(strategy="mean").fit_transform(df_clean[num_cols])
    df_clean[cat_cols] = SimpleImputer(strategy="most_frequent").fit_transform(df_clean[cat_cols])

    df_model = df_clean.drop("Applicant_ID", axis=1).copy()

    le_edu = LabelEncoder()
    df_model["Education_Level"] = le_edu.fit_transform(df_model["Education_Level"])

    le_target = LabelEncoder()
    df_model["Loan_Approved"] = le_target.fit_transform(df_model["Loan_Approved"])

    ohe = OneHotEncoder(drop="first", sparse_output=False, handle_unknown="ignore")
    encoded = ohe.fit_transform(df_model[OHE_COLS])
    encoded_df = pd.DataFrame(
        encoded,
        columns=ohe.get_feature_names_out(OHE_COLS),
        index=df_model.index,
    )
    df_model = pd.concat([df_model.drop(columns=OHE_COLS), encoded_df], axis=1)

    df_model["DTI_Ratio_sq"] = df_model["DTI_Ratio"] ** 2
    df_model["Credit_Score_sq"] = df_model["Credit_Score"] ** 2

    X = df_model.drop(columns=["Loan_Approved", "Credit_Score", "DTI_Ratio"])
    y = df_model["Loan_Approved"]
    feature_columns = X.columns.tolist()

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )

    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_test_scaled = scaler.transform(X_test)

    classifiers = {
        "Naive Bayes": GaussianNB(),
        "Logistic Regression": LogisticRegression(),
        "KNN (k=5)": KNeighborsClassifier(n_neighbors=5),
    }

    models = {}
    model_metrics = {}
    for name, clf in classifiers.items():
        clf.fit(X_train_scaled, y_train)
        y_pred = clf.predict(X_test_scaled)
        models[name] = clf
        model_metrics[name] = {
            "Accuracy": round(float(accuracy_score(y_test, y_pred)), 4),
            "Precision": round(float(precision_score(y_test, y_pred)), 4),
            "Recall": round(float(recall_score(y_test, y_pred)), 4),
            "F1 Score": round(float(f1_score(y_test, y_pred)), 4),
        }

    return {
        "raw_df": raw_df,
        "df_clean": df_clean,
        "le_edu": le_edu,
        "ohe": ohe,
        "scaler": scaler,
        "feature_columns": feature_columns,
        "models": models,
        "model_metrics": model_metrics,
    }


STATE = load_and_train()


def prepare_features(payload):
    row = {
        "Applicant_Income": float(payload["applicant_income"]),
        "Coapplicant_Income": float(payload["coapplicant_income"]),
        "Age": float(payload["age"]),
        "Dependents": float(payload["dependents"]),
        "Existing_Loans": float(payload["existing_loans"]),
        "Savings": float(payload["savings"]),
        "Collateral_Value": float(payload["collateral_value"]),
        "Loan_Amount": float(payload["loan_amount"]),
        "Loan_Term": float(payload["loan_term"]),
        "Education_Level": STATE["le_edu"].transform([payload["education_level"]])[0],
        "DTI_Ratio_sq": float(payload["dti_ratio"]) ** 2,
        "Credit_Score_sq": float(payload["credit_score"]) ** 2,
    }

    cat_df = pd.DataFrame(
        [
            {
                "Employment_Status": payload["employment_status"],
                "Marital_Status": payload["marital_status"],
                "Loan_Purpose": payload["loan_purpose"],
                "Property_Area": payload["property_area"],
                "Gender": payload["gender"],
                "Employer_Category": payload["employer_category"],
            }
        ]
    )
    encoded = STATE["ohe"].transform(cat_df[OHE_COLS])
    for col_name, val in zip(STATE["ohe"].get_feature_names_out(OHE_COLS), encoded[0]):
        row[col_name] = float(val)

    X_row = pd.DataFrame([row])[STATE["feature_columns"]]
    return STATE["scaler"].transform(X_row)


def predict_with_model(model_name, X_scaled):
    clf = STATE["models"][model_name]
    pred = int(clf.predict(X_scaled)[0])
    proba = clf.predict_proba(X_scaled)[0]
    rejected_prob = round(float(proba[0]) * 100, 2)
    approved_prob = round(float(proba[1]) * 100, 2)
    return pred, approved_prob, rejected_prob


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/stats")
def api_stats():
    df = STATE["df_clean"]
    total = int(len(df))
    approved = int((df["Loan_Approved"] == "Yes").sum())
    rejected = int((df["Loan_Approved"] == "No").sum())
    approval_rate = round((approved / total) * 100, 1) if total else 0.0
    return jsonify(
        {
            "total": total,
            "approved": approved,
            "rejected": rejected,
            "approval_rate": approval_rate,
            "features": int(len(df.columns)),
        }
    )


@app.route("/api/analysis")
def api_analysis():
    df = STATE["df_clean"]

    pie_counts = df["Loan_Approved"].value_counts()
    pie_labels = ["No", "Yes"]
    pie_values = [int(pie_counts.get(lbl, 0)) for lbl in pie_labels]

    edu_counts = df["Education_Level"].value_counts()
    emp_counts = df["Employment_Status"].value_counts()
    purpose_counts = df["Loan_Purpose"].value_counts()

    inc_counts, inc_edges = np.histogram(df["Applicant_Income"], bins=20)
    cred_counts, cred_edges = np.histogram(df["Credit_Score"], bins=20)

    inc_by_app = df.groupby("Loan_Approved")["Applicant_Income"].mean()
    cred_by_app = df.groupby("Loan_Approved")["Credit_Score"].mean()

    return jsonify(
        {
            "pie": {"labels": pie_labels, "values": pie_values},
            "education": {
                "labels": edu_counts.index.tolist(),
                "values": [int(v) for v in edu_counts.values],
            },
            "employment": {
                "labels": emp_counts.index.tolist(),
                "values": [int(v) for v in emp_counts.values],
            },
            "loan_purpose": {
                "labels": purpose_counts.index.tolist(),
                "values": [int(v) for v in purpose_counts.values],
            },
            "income_hist": {
                "labels": [f"{int(edge):,}" for edge in inc_edges[:-1]],
                "values": [int(v) for v in inc_counts],
            },
            "credit_hist": {
                "labels": [str(int(edge)) for edge in cred_edges[:-1]],
                "values": [int(v) for v in cred_counts],
            },
            "income_by_approval": {
                "labels": ["No", "Yes"],
                "values": [round(float(inc_by_app.get(k, 0)), 0) for k in ["No", "Yes"]],
            },
            "credit_by_approval": {
                "labels": ["No", "Yes"],
                "values": [round(float(cred_by_app.get(k, 0)), 1) for k in ["No", "Yes"]],
            },
        }
    )


@app.route("/api/models")
def api_models():
    return jsonify(STATE["model_metrics"])


@app.route("/api/radar_averages")
def api_radar_averages():
    df = STATE["df_clean"]
    approved_df = df[df["Loan_Approved"] == "Yes"]
    averages = []
    for col, (low, high, invert) in RADAR_BOUNDS.items():
        norm = ((approved_df[col] - low) / (high - low)).clip(0.0, 1.0)
        if invert:
            norm = 1.0 - norm
        averages.append(round(float(norm.mean()), 4))
    return jsonify({"averages": averages})


@app.route("/api/random_sample")
def api_random_sample():
    row = STATE["df_clean"].sample(n=1).iloc[0]
    return jsonify(
        {
            "applicant_income": int(round(row["Applicant_Income"])),
            "coapplicant_income": int(round(row["Coapplicant_Income"])),
            "credit_score": int(round(row["Credit_Score"])),
            "dti_ratio": round(float(row["DTI_Ratio"]), 2),
            "savings": int(round(row["Savings"])),
            "collateral_value": int(round(row["Collateral_Value"])),
            "age": int(round(row["Age"])),
            "gender": str(row["Gender"]),
            "marital_status": str(row["Marital_Status"]),
            "dependents": int(round(row["Dependents"])),
            "education_level": str(row["Education_Level"]),
            "employment_status": str(row["Employment_Status"]),
            "employer_category": str(row["Employer_Category"]),
            "existing_loans": int(round(row["Existing_Loans"])),
            "loan_amount": int(round(row["Loan_Amount"])),
            "loan_term": int(round(row["Loan_Term"])),
            "loan_purpose": str(row["Loan_Purpose"]),
            "property_area": str(row["Property_Area"]),
            "actual_label": str(row["Loan_Approved"]),
        }
    )


@app.route("/api/predict", methods=["POST"])
def api_predict():
    try:
        payload = request.get_json(force=True) or {}
        X_scaled = prepare_features(payload)
        pred, approved_prob, rejected_prob = predict_with_model("Naive Bayes", X_scaled)
        return jsonify(
            {
                "prediction": pred,
                "approved_prob": approved_prob,
                "rejected_prob": rejected_prob,
                "result_label": "APPROVED" if pred == 1 else "REJECTED",
            }
        )
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/predict_all", methods=["POST"])
def api_predict_all():
    try:
        payload = request.get_json(force=True) or {}
        X_scaled = prepare_features(payload)
        results = {}
        for name in ["Naive Bayes", "Logistic Regression", "KNN (k=5)"]:
            pred, approved_prob, rejected_prob = predict_with_model(name, X_scaled)
            results[name] = {
                "prediction": pred,
                "approved_prob": approved_prob,
                "rejected_prob": rejected_prob,
                "label": "APPROVED" if pred == 1 else "REJECTED",
            }
        return jsonify(results)
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/suggest", methods=["POST"])
def api_suggest():
    try:
        payload = request.get_json(force=True) or {}
        suggestions = []

        # 1. Credit Score (higher is better)
        cur_cs = int(round(float(payload["credit_score"])))
        for cs in range(min(cur_cs + 5, 800), 800, 5):
            test = dict(payload, credit_score=cs)
            pred, _, _ = predict_with_model("Naive Bayes", prepare_features(test))
            if pred == 1:
                suggestions.append(
                    {
                        "icon": "📈",
                        "field": "Credit Score",
                        "current": cur_cs,
                        "needed": cs,
                        "change": f"Increase by {cs - cur_cs} points  ({cur_cs} → {cs})",
                    }
                )
                break

        # 2. DTI Ratio (lower is better)
        cur_dti = round(float(payload["dti_ratio"]), 2)
        dti = round(cur_dti - 0.02, 2)
        while dti >= 0.10:
            test = dict(payload, dti_ratio=dti)
            pred, _, _ = predict_with_model("Naive Bayes", prepare_features(test))
            if pred == 1:
                suggestions.append(
                    {
                        "icon": "📉",
                        "field": "DTI Ratio",
                        "current": cur_dti,
                        "needed": dti,
                        "change": f"Reduce from {cur_dti:.2f} to {dti:.2f}",
                    }
                )
                break
            dti = round(dti - 0.02, 2)

        # 3. Applicant Income (higher is better)
        cur_inc = int(round(float(payload["applicant_income"])))
        inc_step = max(500, int(round(cur_inc * 0.1)))
        for inc in range(cur_inc + inc_step, 20001, inc_step):
            inc_clamped = min(inc, 19988)
            test = dict(payload, applicant_income=inc_clamped)
            pred, _, _ = predict_with_model("Naive Bayes", prepare_features(test))
            if pred == 1:
                suggestions.append(
                    {
                        "icon": "💰",
                        "field": "Applicant Income",
                        "current": cur_inc,
                        "needed": inc_clamped,
                        "change": f"Increase to ₹{inc_clamped:,}  (+{inc_clamped - cur_inc:,})",
                    }
                )
                break

        # 4. Loan Amount (lower is better)
        cur_loan = int(round(float(payload["loan_amount"])))
        loan_step = max(500, int(round(cur_loan * 0.1)))
        for loan in range(cur_loan - loan_step, 1000, -loan_step):
            loan_clamped = max(loan, 1015)
            test = dict(payload, loan_amount=loan_clamped)
            pred, _, _ = predict_with_model("Naive Bayes", prepare_features(test))
            if pred == 1:
                suggestions.append(
                    {
                        "icon": "🏦",
                        "field": "Loan Amount",
                        "current": cur_loan,
                        "needed": loan_clamped,
                        "change": f"Reduce to ₹{loan_clamped:,}  (-{cur_loan - loan_clamped:,})",
                    }
                )
                break

        # 5. Savings (higher is better)
        cur_sav = int(round(float(payload["savings"])))
        for sav in range(cur_sav + 2000, 20001, 2000):
            sav_clamped = min(sav, 19996)
            test = dict(payload, savings=sav_clamped)
            pred, _, _ = predict_with_model("Naive Bayes", prepare_features(test))
            if pred == 1:
                suggestions.append(
                    {
                        "icon": "💎",
                        "field": "Savings",
                        "current": cur_sav,
                        "needed": sav_clamped,
                        "change": f"Increase to ₹{sav_clamped:,}  (+{sav_clamped - cur_sav:,})",
                    }
                )
                break

        # 6. Collateral Value (higher is better)
        cur_col = int(round(float(payload["collateral_value"])))
        for col in range(cur_col + 5000, 50001, 5000):
            col_clamped = min(col, 49954)
            test = dict(payload, collateral_value=col_clamped)
            pred, _, _ = predict_with_model("Naive Bayes", prepare_features(test))
            if pred == 1:
                suggestions.append(
                    {
                        "icon": "🏠",
                        "field": "Collateral Value",
                        "current": cur_col,
                        "needed": col_clamped,
                        "change": f"Increase to ₹{col_clamped:,}  (+{col_clamped - cur_col:,})",
                    }
                )
                break

        return jsonify({"suggestions": suggestions[:4]})
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    host = "0.0.0.0" if "PORT" in os.environ else "127.0.0.1"
    app.run(host=host, port=port, debug=False)
