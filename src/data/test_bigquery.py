
from google.cloud import bigquery


def main():
    project_id = "zinc-fold-496614-m7"

    client = bigquery.Client(project=project_id)

    query = """
        SELECT COUNT(*) AS total_customers
        FROM `bigquery-public-data.thelook_ecommerce.users`
    """

    query_job = client.query(query)
    result = next(iter(query_job.result()))

    print("================================")
    print("BIGQUERY CONNECTION SUCCESSFUL")
    print("================================")
    print(f"Total customers: {result.total_customers}")


if __name__ == "__main__":
    main()
