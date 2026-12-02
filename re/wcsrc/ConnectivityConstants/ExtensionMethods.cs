using System.Threading.Tasks;

namespace ConnectivityConstants;

public static class ExtensionMethods
{
	public static async void Await(this Task task)
	{
		await task;
	}
}
